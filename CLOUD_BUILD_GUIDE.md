# Civarımda — Bulutta Hızlı APK & AAB Derleme Kılavuzu

Bu kurulum sayesinde bilgisayarınıza **`node_modules`, npm, Java veya Android Studio kurmadan** sadece kodlarınızı yazıp GitHub'a göndererek **ücretsiz** ve **hızlı** şekilde `.apk` (telefon testi için) ve `.aab` (Google Play Store için) alabilirsiniz.

---

## Yapılan Hızlandırma ve Güvenlik İyileştirmeleri

1. **4 mimari yerine akıllı mimari seçimi:**
   * Eskiden her derlemede `armeabi-v7a, arm64-v8a, x86, x86_64` (4 mimari) derleniyordu.
   * **Hızlı Test APK (`apk-fast`)** sadece `arm64-v8a` derler (**~4 kat hız** — güncel tüm Android telefonlarda çalışır).
   * **Play Store AAB / Tam Sürüm (`aab-playstore` / `apk-and-aab`)** gereksiz emülatör mimarilerini (`x86`, `x86_64`) atıp sadece `arm64-v8a, armeabi-v7a` derler (**~2 kat hız**).
2. **Çok katmanlı önbellek (Cache):** `npm`, `Gradle` ve C++/NDK (`ccache`) önbellekleri aktif edildi. İlk derleme ~6–10 dk, sonraki derlemeler **2–4 dk** (Public repoda 4 vCPU / 16 GB RAM ile) sürer.
3. **PC'de `npm install` gerektirmez:** `package.json`'a yeni paket ekleseniz bile bulutta otomatik `npm install --legacy-peer-deps` devreye girer.
4. **Public Repo Güvenliği:** `android/gradle.properties` içindeki sabit keystore şifreleri kaldırıldı. Keystore bilgileri yalnızca **GitHub Secrets** üzerinden okunur.

---

## 1. Telefona Hızlı APK Alma (Kurulum Gerektirmeden)

Hiçbir Secret eklemeden bile hemen çalışır (otomatik `debug.keystore` ile imzalar ve bağımsız çalışan Release APK üretir):

1. Bu klasörü (`civarimda_mobile-main`) GitHub deponuza pushlayın (hız için **Public** repo önerilir: 4 vCPU, 16 GB RAM, sınırsız dakika).
2. `main` dalına her push yaptığınızda derleme otomatik başlar **veya** GitHub'da:
   * **Actions → Civarımda Android Build (APK & AAB) → Run workflow** butonuna basın.
   * İstediğiniz modu seçin:
     * `apk-fast`: En hızlı test APK'sı (`arm64-v8a`, 2–4 dk)
     * `apk-and-aab`: Hem APK hem Google Play AAB (`arm64-v8a, armeabi-v7a`)
     * `aab-playstore`: Sadece Google Play AAB (`arm64-v8a, armeabi-v7a`)
3. **Telefondan 1 tıkla indirme:**
   * Derleme bitince telefon tarayıcınızdan GitHub deponuzun **Releases → Civarımda Android (Son Sürüm)** sayfasını açıp `civarimda-release.apk` dosyasına dokunun (zip açmanıza gerek yok, doğrudan kurulur).
   * Alternatif olarak Actions sayfasının altındaki **Artifacts** bölümünden de ziplemeden doğrudan `.apk` / `.aab` indirebilirsiniz.

---

## 2. Google Play Store (`.aab`) İçin Release Keystore Ekleme

Test APK'sı için zorunlu değildir; ancak Google Play Store'a yükleyeceğiniz `.aab` için gerçek imzalama anahtarınızı GitHub Secrets'a eklemelisiniz:

1. Elinizdeki `release.keystore` dosyasını PowerShell'de tek satır Base64 metnine çevirin:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("release.keystore")) | Set-Clipboard
   ```
   *(Sonuç otomatik panoya kopyalanır.)*
2. GitHub deponuzda **Settings → Secrets and variables → Actions → New repository secret** yolunu izleyin ve şu 4 Secret'ı ekleyin:
   * `ANDROID_KEYSTORE_BASE64`: Panodaki Base64 metni
   * `ANDROID_KEY_ALIAS`: Örn. `civarimda-key`
   * `ANDROID_KEYSTORE_PASSWORD`: Keystore şifreniz
   * `ANDROID_KEY_PASSWORD`: Key şifreniz (keystore şifresiyle aynıysa bunu boş bırakabilirsiniz)
3. Artık `apk-and-aab` veya `aab-playstore` çalıştırdığınızda dosya otomatik olarak **Play Store imzalı** üretilir.

> **Önemli Güvenlik Notu:** Eğer bu depoyu daha önce eski `gradle.properties` ile GitHub'a attıysanız ve şimdi **Public** yapacaksanız, eski commit geçmişinde eski şifre görünmemesi için **yeni bir public repo** oluşturup bu güncel dosyaları ilk commit olarak atmanız (ve yeni bir keystore şifresi kullanmanız) en güvenlisidir.

---

## 3. Depo Gizli (Private) Kalsın Ama Hızlı Derlensin İsterseniz: CircleCI

Kodunuzu Public yapmak istemiyorsanız, projeye hazır **`.circleci/config.yml`** dosyası da eklendi:

1. [circleci.com](https://circleci.com) adresine GitHub hesabınızla ücretsiz giriş yapın (ayda 30.000 kredi ücretsiz).
2. Private deponuzu seçip **Use Existing Config** (`.circleci/config.yml`) deyin.
3. CircleCI otomatik olarak **4 vCPU / 15 GB RAM** (`large`) makinede ayda ~1.500 dakika ücretsiz derleme yapar.
4. Play Store imzalaması için aynı 4 değişkeni (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`) CircleCI **Project Settings → Environment Variables** kısmına eklemeniz yeterlidir.
5. Çıkan `.apk` ve `.aab` dosyalarını CircleCI iş sayfasındaki **Artifacts** sekmesinden indirebilirsiniz.
