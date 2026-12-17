-keepattributes JavascriptInterface
-keep class com.dreamhell.egida.MainActivity$Bridge { *; }
-keepclassmembers class com.dreamhell.egida.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.dreamhell.egida.License { *; }
-keep class com.dreamhell.egida.PhotoProvider { *; }
