# ProGuard / R8 rules for WingScore Online (production sideloadRelease & playStoreRelease builds)
# Keeps app and Capacitor classes un-obfuscated so Play Protect & Capacitor reflection stay 100% clean
-keep class com.wingscoreonline.app.** { *; }
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class org.apache.cordova.** { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod <methods>;
}
-dontwarn org.apache.cordova.**
