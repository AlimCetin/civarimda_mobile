import Foundation
import CryptoKit
import Security
import React

/**
 * Civarımda iOS Self-Hosted OTA Bundle Yöneticisi.
 * - SHA-256 + RSA-SHA256 (PKCS#1 v1.5) doğrulaması
 * - Çökme korumalı Boot-Guard (pending -> markBundleReady -> otomatik rollback)
 */
@objc(OtaBundleModule)
class OtaBundleModule: NSObject {

  private static let keyActiveId = "civarimda_ota_active_id"
  private static let keyActivePath = "civarimda_ota_active_path"
  private static let keyPrevId = "civarimda_ota_prev_id"
  private static let keyPrevPath = "civarimda_ota_prev_path"
  private static let keyPendingId = "civarimda_ota_pending_id"
  private static let keyPendingPath = "civarimda_ota_pending_path"
  private static let keyPendingAttempts = "civarimda_ota_pending_attempts"

  @objc static func requiresMainQueueSetup() -> Bool {
    return false
  }

  /// AppDelegate.bundleURL() tarafından uygulama açılışında çağrılır.
  @objc static func resolveStartupBundleURL() -> URL? {
    let defaults = UserDefaults.standard
    let fm = FileManager.default

    if let pendingPath = defaults.string(forKey: keyPendingPath), !pendingPath.isEmpty {
      if fm.fileExists(atPath: pendingPath) {
        let attempts = defaults.integer(forKey: keyPendingAttempts)
        if attempts == 0 {
          defaults.set(1, forKey: keyPendingAttempts)
          defaults.synchronize()
          return URL(fileURLWithPath: pendingPath)
        } else {
          // Çökme algılandı: pending bundle'ı temizle ve kararlı sürüme geri dön
          let dir = URL(fileURLWithPath: pendingPath).deletingLastPathComponent()
          try? fm.removeItem(at: dir)
          defaults.removeObject(forKey: keyPendingId)
          defaults.removeObject(forKey: keyPendingPath)
          defaults.set(0, forKey: keyPendingAttempts)
          defaults.synchronize()
        }
      } else {
        defaults.removeObject(forKey: keyPendingId)
        defaults.removeObject(forKey: keyPendingPath)
        defaults.set(0, forKey: keyPendingAttempts)
      }
    }

    if let activePath = defaults.string(forKey: keyActivePath),
       !activePath.isEmpty,
       fm.fileExists(atPath: activePath) {
      return URL(fileURLWithPath: activePath)
    }

    return nil
  }

  @objc func getState(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    let defaults = UserDefaults.standard
    resolve([
      "activeBundleId": defaults.string(forKey: Self.keyActiveId) as Any,
      "pendingBundleId": defaults.string(forKey: Self.keyPendingId) as Any,
      "previousBundleId": defaults.string(forKey: Self.keyPrevId) as Any,
      "hasActiveBundle": (defaults.string(forKey: Self.keyActivePath)?.isEmpty == false)
    ])
  }

  @objc func markBundleReady(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    let defaults = UserDefaults.standard
    if let pendingId = defaults.string(forKey: Self.keyPendingId),
       let pendingPath = defaults.string(forKey: Self.keyPendingPath),
       !pendingId.isEmpty, !pendingPath.isEmpty {
      let oldActiveId = defaults.string(forKey: Self.keyActiveId)
      let oldActivePath = defaults.string(forKey: Self.keyActivePath)
      let oldPrevPath = defaults.string(forKey: Self.keyPrevPath)

      defaults.set(oldActiveId, forKey: Self.keyPrevId)
      defaults.set(oldActivePath, forKey: Self.keyPrevPath)
      defaults.set(pendingId, forKey: Self.keyActiveId)
      defaults.set(pendingPath, forKey: Self.keyActivePath)
      defaults.removeObject(forKey: Self.keyPendingId)
      defaults.removeObject(forKey: Self.keyPendingPath)
      defaults.set(0, forKey: Self.keyPendingAttempts)
      defaults.synchronize()

      if let oldPrev = oldPrevPath, oldPrev != pendingPath, oldPrev != oldActivePath {
        let dir = URL(fileURLWithPath: oldPrev).deletingLastPathComponent()
        try? FileManager.default.removeItem(at: dir)
      }
    }
    resolve(true)
  }

  @objc func clearOtaBundles(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    let defaults = UserDefaults.standard
    [Self.keyActiveId, Self.keyActivePath, Self.keyPrevId, Self.keyPrevPath, Self.keyPendingId, Self.keyPendingPath, Self.keyPendingAttempts].forEach {
      defaults.removeObject(forKey: $0)
    }
    if let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first {
      try? FileManager.default.removeItem(at: appSupport.appendingPathComponent("civarimda_ota"))
    }
    resolve(true)
  }

  @objc func downloadAndVerifyBundle(
    _ bundleUrl: String,
    bundleId: String,
    expectedSha256: String,
    rsaSignature: String,
    publicKeyPem: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let url = URL(string: bundleUrl), (url.scheme == "https" || url.scheme == "http") else {
      reject("OTA_URL_ERROR", "Geçersiz OTA URL adresi.", nil)
      return
    }

    let safeId = bundleId.replacingOccurrences(of: "[^a-zA-Z0-9_-]", with: "", options: .regularExpression)
    guard !safeId.isEmpty else {
      reject("OTA_ID_ERROR", "Geçersiz bundle kimliği.", nil)
      return
    }

    URLSession.shared.dataTask(with: url) { data, response, error in
      if let error = error {
        reject("OTA_DOWNLOAD_ERROR", error.localizedDescription, error)
        return
      }
      guard let httpRes = response as? HTTPURLResponse, (200...299).contains(httpRes.statusCode), let data = data else {
        reject("OTA_HTTP_ERROR", "OTA paketi indirilemedi.", nil)
        return
      }

      // 1. SHA-256 Doğrulama
      let digest = SHA256.hash(data: data)
      let actualSha256 = digest.map { String(format: "%02x", $0) }.joined()
      if actualSha256.lowercased() != expectedSha256.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
        reject("OTA_HASH_MISMATCH", "OTA SHA-256 bütünlük doğrulaması başarısız.", nil)
        return
      }

      // 2. RSA-SHA256 İmza Doğrulama
      let cleanSig = rsaSignature.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "sig:", with: "")
      guard Self.verifyRsaSignature(message: actualSha256, base64Signature: cleanSig, publicKeyPem: publicKeyPem) else {
        reject("OTA_SIGNATURE_INVALID", "OTA RSA imza doğrulaması başarısız.", nil)
        return
      }

      do {
        let fm = FileManager.default
        let appSupport = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let targetDir = appSupport.appendingPathComponent("civarimda_ota/\(safeId)", isDirectory: true)
        if fm.fileExists(atPath: targetDir.path) {
          try fm.removeItem(at: targetDir)
        }
        try fm.createDirectory(at: targetDir, withIntermediateDirectories: true)

        let bundleFile = targetDir.appendingPathComponent("main.jsbundle")
        try data.write(to: bundleFile, options: .atomic)

        let defaults = UserDefaults.standard
        defaults.set(safeId, forKey: Self.keyPendingId)
        defaults.set(bundleFile.path, forKey: Self.keyPendingPath)
        defaults.set(0, forKey: Self.keyPendingAttempts)
        defaults.synchronize()

        resolve([
          "bundleId": safeId,
          "bundlePath": bundleFile.path,
          "sizeBytes": data.count
        ])
      } catch {
        reject("OTA_WRITE_ERROR", error.localizedDescription, error)
      }
    }.resume()
  }

  @objc func reloadApp(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      RCTTriggerReloadCommandListeners("Civarimda OTA Update")
      resolve(true)
    }
  }

  private static func verifyRsaSignature(message: String, base64Signature: String, publicKeyPem: String) -> Bool {
    let cleanedPem = publicKeyPem
      .replacingOccurrences(of: "-----BEGIN PUBLIC KEY-----", with: "")
      .replacingOccurrences(of: "-----END PUBLIC KEY-----", with: "")
      .components(separatedBy: .whitespacesAndNewlines)
      .joined()

    guard let keyData = Data(base64Encoded: cleanedPem),
          let sigData = Data(base64Encoded: base64Signature),
          let msgData = message.data(using: .utf8) else {
      return false
    }

    let keyAttrs: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeRSA,
      kSecAttrKeyClass as String: kSecAttrKeyClassPublic
    ]
    guard let secKey = SecKeyCreateWithData(keyData as CFData, keyAttrs as CFDictionary, nil) else {
      return false
    }

    return SecKeyVerifySignature(
      secKey,
      .rsaSignatureMessagePKCS1v15SHA256,
      msgData as CFData,
      sigData as CFData,
      nil
    )
  }
}
