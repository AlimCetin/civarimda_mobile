#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(OtaBundleModule, NSObject)

RCT_EXTERN_METHOD(getState:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(markBundleReady:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(clearOtaBundles:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(downloadAndVerifyBundle:(NSString *)bundleUrl
                  bundleId:(NSString *)bundleId
                  expectedSha256:(NSString *)expectedSha256
                  rsaSignature:(NSString *)rsaSignature
                  publicKeyPem:(NSString *)publicKeyPem
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(reloadApp:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
