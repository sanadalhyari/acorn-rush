# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# Libraries that are started by name need their no-argument constructor, which the shrinker otherwise
# removes: without these rules the release build closes as soon as it opens.
# WorkManager's database (comes with Google's ads library):
-keep class * extends androidx.room.RoomDatabase { <init>(); }
# Cordova plugins (the in-app purchase plugin):
-keep class * extends org.apache.cordova.CordovaPlugin { <init>(); *; }
