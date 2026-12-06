package com.civarimda.app

import android.content.Context
import android.content.Intent
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.zip.GZIPInputStream
import java.util.zip.ZipInputStream
import kotlin.concurrent.thread

/**
 * Civarımda Kendi Barındırdığımız (Self-Hosted) Güvenli OTA Bundle Yöneticisi.
 * - SHA-256 bütünlük + RSA-SHA256 dijital imza doğrulaması
 * - Zip Slip korumalı güvenli arşiv açma
 * - Çökme korumalı Boot-Guard: Yeni bundle açılışta çökerse bir önceki kararlı sürüme veya yerleşik bundle'a otomatik geri döner.
 */
class OtaBundleModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "OtaBundleModule"

    companion object {
        private const val PREFS_NAME = "civarimda_ota_prefs"
        private const val KEY_ACTIVE_ID = "active_bundle_id"
        private const val KEY_ACTIVE_PATH = "active_bundle_path"
        private const val KEY_PREV_ID = "previous_bundle_id"
        private const val KEY_PREV_PATH = "previous_bundle_path"
        private const val KEY_PENDING_ID = "pending_bundle_id"
        private const val KEY_PENDING_PATH = "pending_bundle_path"
        private const val KEY_PENDING_ATTEMPTS = "pending_boot_attempts"
        private const val MAX_OTA_DOWNLOAD_BYTES = 55L * 1024L * 1024L

        /**
         * MainApplication.getJSBundleFile() tarafından uygulama başlarken senkron olarak çağrılır.
         */
        @JvmStatic
        fun resolveStartupBundlePath(context: Context): String? {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val pendingPath = prefs.getString(KEY_PENDING_PATH, null)
            val pendingAttempts = prefs.getInt(KEY_PENDING_ATTEMPTS, 0)

            if (!pendingPath.isNullOrBlank()) {
                val pendingFile = File(pendingPath)
                if (pendingFile.exists() && pendingFile.length() > 0L) {
                    if (pendingAttempts == 0) {
                        // İlk deneme: senkron commit ile işaretle; JS açılışta markBundleReady() çağırmazsa bir sonraki açılışta rollback yapılır
                        prefs.edit().putInt(KEY_PENDING_ATTEMPTS, 1).commit()
                        return pendingFile.absolutePath
                    } else {
                        // Önceki açılış çöktü -> bozuk pending bundle'ı temizle ve kararlı sürüme otomatik geri dön!
                        pendingFile.parentFile?.deleteRecursively()
                        prefs.edit()
                            .remove(KEY_PENDING_ID)
                            .remove(KEY_PENDING_PATH)
                            .putInt(KEY_PENDING_ATTEMPTS, 0)
                            .commit()
                    }
                } else {
                    prefs.edit()
                        .remove(KEY_PENDING_ID)
                        .remove(KEY_PENDING_PATH)
                        .putInt(KEY_PENDING_ATTEMPTS, 0)
                        .commit()
                }
            }

            val activePath = prefs.getString(KEY_ACTIVE_PATH, null)
            if (!activePath.isNullOrBlank()) {
                val activeFile = File(activePath)
                if (activeFile.exists() && activeFile.length() > 0L) {
                    return activeFile.absolutePath
                }
            }

            return null
        }
    }

    @ReactMethod
    fun getState(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val map = Arguments.createMap().apply {
                putString("activeBundleId", prefs.getString(KEY_ACTIVE_ID, null))
                putString("pendingBundleId", prefs.getString(KEY_PENDING_ID, null))
                putString("previousBundleId", prefs.getString(KEY_PREV_ID, null))
                putBoolean("hasActiveBundle", !prefs.getString(KEY_ACTIVE_PATH, null).isNullOrBlank())
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("OTA_STATE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun markBundleReady(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val pendingId = prefs.getString(KEY_PENDING_ID, null)
            val pendingPath = prefs.getString(KEY_PENDING_PATH, null)

            if (!pendingId.isNullOrBlank() && !pendingPath.isNullOrBlank()) {
                val oldActiveId = prefs.getString(KEY_ACTIVE_ID, null)
                val oldActivePath = prefs.getString(KEY_ACTIVE_PATH, null)
                val oldPrevPath = prefs.getString(KEY_PREV_PATH, null)

                prefs.edit()
                    .putString(KEY_PREV_ID, oldActiveId)
                    .putString(KEY_PREV_PATH, oldActivePath)
                    .putString(KEY_ACTIVE_ID, pendingId)
                    .putString(KEY_ACTIVE_PATH, pendingPath)
                    .remove(KEY_PENDING_ID)
                    .remove(KEY_PENDING_PATH)
                    .putInt(KEY_PENDING_ATTEMPTS, 0)
                    .commit()

                // Artık kullanılmayan bir önceki yedek dizini temizle
                if (!oldPrevPath.isNullOrBlank() && oldPrevPath != pendingPath && oldPrevPath != oldActivePath) {
                    File(oldPrevPath).parentFile?.deleteRecursively()
                }
            }

            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OTA_READY_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun clearOtaBundles(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit().clear().commit()
            File(reactContext.filesDir, "civarimda_ota").deleteRecursively()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OTA_CLEAR_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun downloadAndVerifyBundle(
        bundleUrl: String,
        bundleId: String,
        expectedSha256: String,
        rsaSignature: String,
        publicKeyPem: String,
        promise: Promise
    ) {
        thread(start = true, name = "CivarimdaOtaDownload") {
            var stagingDir: File? = null
            try {
                if (!bundleUrl.startsWith("https://") && !bundleUrl.startsWith("http://")) {
                    throw IllegalArgumentException("Geçersiz OTA URL protokolü.")
                }
                val safeId = bundleId.replace(Regex("[^a-zA-Z0-9_-]"), "")
                if (safeId.isBlank()) {
                    throw IllegalArgumentException("Geçersiz bundle kimliği.")
                }

                val otaRoot = File(reactContext.filesDir, "civarimda_ota")
                if (!otaRoot.exists()) otaRoot.mkdirs()

                stagingDir = File(otaRoot, "staging_$safeId")
                if (stagingDir.exists()) stagingDir.deleteRecursively()
                stagingDir.mkdirs()

                val cleanPath = URL(bundleUrl).path.lowercase()
                val rawExt = when {
                    cleanPath.endsWith(".zip") -> ".zip"
                    cleanPath.endsWith(".gz") -> ".gz"
                    cleanPath.endsWith(".hbc") -> ".hbc"
                    cleanPath.endsWith(".js") -> ".js"
                    else -> ".bundle"
                }
                val downloadedFile = File(stagingDir, "payload$rawExt")

                // 1. Akış halinde indir + SHA-256 hesapla
                val url = URL(bundleUrl)
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 15_000
                    readTimeout = 30_000
                    instanceFollowRedirects = true
                }
                val code = conn.responseCode
                if (code !in 200..299) {
                    throw RuntimeException("OTA indirme HTTP hatası: $code")
                }

                val digest = MessageDigest.getInstance("SHA-256")
                var totalBytes = 0L
                BufferedInputStream(conn.inputStream).use { input ->
                    FileOutputStream(downloadedFile).use { output ->
                        val buf = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            totalBytes += read
                            if (totalBytes > MAX_OTA_DOWNLOAD_BYTES) {
                                throw SecurityException("OTA paketi maksimum boyut sınırını aştı.")
                            }
                            digest.update(buf, 0, read)
                            output.write(buf, 0, read)
                        }
                    }
                }
                conn.disconnect()

                val actualSha256 = digest.digest().joinToString("") { "%02x".format(it) }
                if (!actualSha256.equals(expectedSha256.trim(), ignoreCase = true)) {
                    throw SecurityException("OTA SHA-256 bütünlük doğrulaması başarısız.")
                }

                // 2. RSA-SHA256 dijital imza doğrulaması (Backend crypto.createSign('RSA-SHA256').update(sha256Hex))
                if (publicKeyPem.isNotBlank() && rsaSignature.isNotBlank()) {
                    val sigClean = rsaSignature.trim().removePrefix("sig:")
                    val isValidSig = verifyRsaSignature(actualSha256, sigClean, publicKeyPem)
                    if (!isValidSig) {
                        throw SecurityException("OTA RSA dijital imza doğrulaması başarısız.")
                    }
                } else {
                    throw SecurityException("OTA imza veya ortak anahtar eksik.")
                }

                // 3. Hedef dizine çıkar / taşı
                val targetDir = File(otaRoot, safeId)
                if (targetDir.exists()) targetDir.deleteRecursively()
                targetDir.mkdirs()

                val finalBundleFile = File(targetDir, "index.android.bundle")
                when (rawExt) {
                    ".zip" -> extractBundleFromZip(downloadedFile, targetDir, finalBundleFile)
                    ".gz" -> {
                        GZIPInputStream(FileInputStream(downloadedFile)).use { gz ->
                            FileOutputStream(finalBundleFile).use { out ->
                                gz.copyTo(out)
                            }
                        }
                    }
                    else -> {
                        downloadedFile.copyTo(finalBundleFile, overwrite = true)
                    }
                }

                if (!finalBundleFile.exists() || finalBundleFile.length() == 0L) {
                    throw RuntimeException("Geçerli JS bundle dosyası elde edilemedi.")
                }

                // 4. Pending olarak atomik kaydet (bir sonraki açılışta boot-guard ile denenecek)
                val prefs = reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                prefs.edit()
                    .putString(KEY_PENDING_ID, safeId)
                    .putString(KEY_PENDING_PATH, finalBundleFile.absolutePath)
                    .putInt(KEY_PENDING_ATTEMPTS, 0)
                    .commit()

                stagingDir.deleteRecursively()

                val result = Arguments.createMap().apply {
                    putString("bundleId", safeId)
                    putString("bundlePath", finalBundleFile.absolutePath)
                    putDouble("sizeBytes", finalBundleFile.length().toDouble())
                }
                promise.resolve(result)
            } catch (e: Exception) {
                stagingDir?.deleteRecursively()
                promise.reject("OTA_APPLY_ERROR", e.message ?: "OTA yükleme hatası", e)
            }
        }
    }

    @ReactMethod
    fun reloadApp(promise: Promise) {
        try {
            val ctx = reactContext.applicationContext
            val launchIntent = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
                ctx.startActivity(launchIntent)
                promise.resolve(true)
                Runtime.getRuntime().exit(0)
            } else {
                promise.reject("OTA_RELOAD_ERROR", "Başlatma intenti bulunamadı.")
            }
        } catch (e: Exception) {
            promise.reject("OTA_RELOAD_ERROR", e.message, e)
        }
    }

    private fun verifyRsaSignature(message: String, base64Signature: String, publicKeyPem: String): Boolean {
        val cleanPem = publicKeyPem
            .replace("-----BEGIN PUBLIC KEY-----", "")
            .replace("-----END PUBLIC KEY-----", "")
            .replace("\\s+".toRegex(), "")
        val keyBytes = Base64.decode(cleanPem, Base64.DEFAULT)
        val keySpec = X509EncodedKeySpec(keyBytes)
        val publicKey = KeyFactory.getInstance("RSA").generatePublic(keySpec)

        val verifier = Signature.getInstance("SHA256withRSA")
        verifier.initVerify(publicKey)
        verifier.update(message.toByteArray(Charsets.UTF_8))
        val sigBytes = Base64.decode(base64Signature, Base64.DEFAULT)
        return verifier.verify(sigBytes)
    }

    private fun extractBundleFromZip(zipFile: File, targetDir: File, finalBundleFile: File) {
        val canonicalTarget = targetDir.canonicalPath
        var foundBundle: File? = null

        ZipInputStream(BufferedInputStream(FileInputStream(zipFile))).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                val outFile = File(targetDir, entry.name)
                val canonicalOut = outFile.canonicalPath
                // Zip Slip güvenlik koruması
                if (!canonicalOut.startsWith(canonicalTarget + File.separator)) {
                    throw SecurityException("Geçersiz arşiv yolu tespit edildi (Zip Slip).")
                }
                if (entry.isDirectory) {
                    outFile.mkdirs()
                } else {
                    outFile.parentFile?.mkdirs()
                    FileOutputStream(outFile).use { fos ->
                        zis.copyTo(fos)
                    }
                    val lower = entry.name.lowercase()
                    if (
                        foundBundle == null &&
                        (lower.endsWith(".bundle") || lower.endsWith(".hbc") || lower.endsWith(".js"))
                    ) {
                        foundBundle = outFile
                    }
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }

        val bundleSource = foundBundle ?: throw RuntimeException("Zip arşivi içinde JS/HBC bundle bulunamadı.")
        if (bundleSource.absolutePath != finalBundleFile.absolutePath) {
            bundleSource.copyTo(finalBundleFile, overwrite = true)
        }
    }
}
