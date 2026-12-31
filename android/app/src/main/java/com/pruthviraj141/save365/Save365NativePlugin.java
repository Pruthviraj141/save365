package com.pruthviraj141.save365;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import android.view.Window;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@CapacitorPlugin(name = "Save365Native")
public class Save365NativePlugin extends Plugin {
    private static final int MAX_IMPORT_BYTES = 2 * 1024 * 1024;
    private static final String QR_DIR_NAME = "upi-qr";
    private static final String SAVED_QR_FILE = "saved-qr.png";
    private static final String CACHE_QR_FILE = "payment.png";
    private static final Set<String> KNOWN_UPI_PACKAGES = new HashSet<>(Arrays.asList(
        "net.one97.paytm",
        "com.google.android.apps.nbu.paisa.user",
        "com.phonepe.app",
        "in.org.npci.upiapp",
        "in.amazon.mShop.android.shopping",
        "com.dreamplug.androidapp"
    ));

    private String pendingExportContent = null;

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        try {
            Save365WidgetCompactProvider.refreshAll(getContext());
            Save365WidgetWideProvider.refreshAll(getContext());
        } catch (Exception ignored) {
            // Never invalidate saved money if a widget fails to update.
        }
        call.resolve();
    }

    @PluginMethod
    public void setSystemBars(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        String bgColor = call.getString("bgColor", "#FFF9FA");

        getActivity().runOnUiThread(() -> {
            try {
                Window window = getActivity().getWindow();
                int parsedColor = Color.parseColor(bgColor);
                window.getDecorView().setBackgroundColor(parsedColor);
                if (Build.VERSION.SDK_INT < 35) {
                    window.setStatusBarColor(parsedColor);
                    window.setNavigationBarColor(parsedColor);
                }
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
                    window,
                    window.getDecorView()
                );
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(!dark);
                    controller.setAppearanceLightNavigationBars(!dark);
                }
            } catch (Exception ignored) {
                // Safe fallback
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void consumeLaunchTab(PluginCall call) {
        JSObject ret = new JSObject();
        Activity activity = getActivity();
        if (activity instanceof MainActivity) {
            String tab = ((MainActivity) activity).consumePendingLaunchTab();
            ret.put("tab", tab == null ? JSObject.NULL : tab);
        } else {
            ret.put("tab", JSObject.NULL);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            } else {
                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } catch (Exception ignored) {
            // Safe fallback
        }
        call.resolve();
    }

    @PluginMethod
    public void listUpiApps(PluginCall call) {
        JSArray apps = new JSArray();
        try {
            PackageManager pm = getContext().getPackageManager();
            Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay"));
            List<ResolveInfo> matches = pm.queryIntentActivities(probe, 0);
            Set<String> seen = new HashSet<>();
            for (ResolveInfo info : matches) {
                if (info == null || info.activityInfo == null) continue;
                String pkg = info.activityInfo.packageName;
                if (!UpiPaymentHelper.isValidPackageName(pkg) || seen.contains(pkg)) continue;
                CharSequence rawLabel = info.loadLabel(pm);
                String label = rawLabel != null ? UpiPaymentHelper.sanitizeLabel(rawLabel.toString()) : "";
                if (label.isEmpty()) label = pkg;
                seen.add(pkg);
                JSObject item = new JSObject();
                item.put("packageName", pkg);
                item.put("label", label);
                apps.put(item);
            }
        } catch (Exception ignored) {
            // Return empty list safely
        }
        JSObject ret = new JSObject();
        ret.put("apps", apps);
        call.resolve(ret);
    }

    @PluginMethod
    public void listUpiShareApps(PluginCall call) {
        JSArray apps = new JSArray();
        try {
            PackageManager pm = getContext().getPackageManager();
            Intent probe = new Intent(Intent.ACTION_SEND);
            probe.setType("image/png");
            List<ResolveInfo> matches = pm.queryIntentActivities(probe, 0);
            Set<String> seen = new HashSet<>();
            for (ResolveInfo info : matches) {
                if (info == null || info.activityInfo == null) continue;
                String pkg = info.activityInfo.packageName;
                if (!UpiPaymentHelper.isValidPackageName(pkg) || seen.contains(pkg)) continue;
                if (!KNOWN_UPI_PACKAGES.contains(pkg)) {
                    // Only surface apps that look like UPI/payment apps in this list
                    continue;
                }
                CharSequence rawLabel = info.loadLabel(pm);
                String label = rawLabel != null ? UpiPaymentHelper.sanitizeLabel(rawLabel.toString()) : "";
                if (label.isEmpty()) label = pkg;
                seen.add(pkg);
                JSObject item = new JSObject();
                item.put("packageName", pkg);
                item.put("label", label);
                apps.put(item);
            }
        } catch (Exception ignored) {
            // Return empty list safely
        }
        JSObject ret = new JSObject();
        ret.put("apps", apps);
        call.resolve(ret);
    }

    private File getSavedQrFile() {
        File dir = new File(getContext().getFilesDir(), QR_DIR_NAME);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return new File(dir, SAVED_QR_FILE);
    }

    private File getCacheQrFile() {
        File dir = new File(getContext().getCacheDir(), QR_DIR_NAME);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return new File(dir, CACHE_QR_FILE);
    }

    @PluginMethod
    public void saveUpiQrImage(PluginCall call) {
        JSObject ret = new JSObject();
        String base64 = call.getString("base64Png");
        if (base64 == null || base64.isEmpty()) {
            ret.put("saved", false);
            call.resolve(ret);
            return;
        }
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            if (!UpiPaymentHelper.isValidPngBytes(bytes)) {
                ret.put("saved", false);
                call.resolve(ret);
                return;
            }
            File file = getSavedQrFile();
            try (FileOutputStream out = new FileOutputStream(file, false)) {
                out.write(bytes);
                out.flush();
            }
            ret.put("saved", true);
        } catch (Exception ignored) {
            ret.put("saved", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getUpiQrImage(PluginCall call) {
        JSObject ret = new JSObject();
        File file = getSavedQrFile();
        if (!file.exists() || file.length() == 0 || file.length() > UpiPaymentHelper.MAX_QR_BYTES) {
            ret.put("base64Png", JSObject.NULL);
            call.resolve(ret);
            return;
        }
        try (FileInputStream in = new FileInputStream(file)) {
            ByteArrayOutputStream buf = new ByteArrayOutputStream((int) file.length());
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) != -1) {
                buf.write(chunk, 0, read);
            }
            byte[] bytes = buf.toByteArray();
            if (!UpiPaymentHelper.isValidPngBytes(bytes)) {
                ret.put("base64Png", JSObject.NULL);
            } else {
                ret.put("base64Png", Base64.encodeToString(bytes, Base64.NO_WRAP));
            }
        } catch (Exception ignored) {
            ret.put("base64Png", JSObject.NULL);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void deleteUpiQrImage(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            File saved = getSavedQrFile();
            boolean deleted = !saved.exists() || saved.delete();
            File cached = getCacheQrFile();
            if (cached.exists()) {
                //noinspection ResultOfMethodCallIgnored
                cached.delete();
            }
            ret.put("deleted", deleted);
        } catch (Exception ignored) {
            ret.put("deleted", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void shareUpiQrImage(PluginCall call) {
        JSObject ret = new JSObject();
        Double amountDouble = call.getDouble("amount");
        if (
            amountDouble == null ||
            Double.isNaN(amountDouble) ||
            Double.isInfinite(amountDouble) ||
            amountDouble != Math.rint(amountDouble) ||
            UpiPaymentHelper.formatAmount(amountDouble.intValue()) == null
        ) {
            ret.put("launched", false);
            ret.put("reason", "INVALID_AMOUNT");
            call.resolve(ret);
            return;
        }

        String preferredPackage = call.getString("preferredPackage");
        if (preferredPackage != null && !preferredPackage.isEmpty() && !UpiPaymentHelper.isValidPackageName(preferredPackage)) {
            ret.put("launched", false);
            ret.put("reason", "INVALID_PACKAGE");
            call.resolve(ret);
            return;
        }

        String base64 = call.getString("base64Png");
        boolean useSavedQr = Boolean.TRUE.equals(call.getBoolean("useSavedQr", false));
        byte[] bytes;
        try {
            if (base64 != null && !base64.isEmpty()) {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } else if (useSavedQr) {
                File saved = getSavedQrFile();
                if (!saved.exists() || saved.length() == 0 || saved.length() > UpiPaymentHelper.MAX_QR_BYTES) {
                    ret.put("launched", false);
                    ret.put("reason", "NO_QR_FILE");
                    call.resolve(ret);
                    return;
                }
                try (FileInputStream in = new FileInputStream(saved)) {
                    ByteArrayOutputStream buf = new ByteArrayOutputStream((int) saved.length());
                    byte[] chunk = new byte[8192];
                    int read;
                    while ((read = in.read(chunk)) != -1) {
                        buf.write(chunk, 0, read);
                    }
                    bytes = buf.toByteArray();
                }
            } else {
                ret.put("launched", false);
                ret.put("reason", "NO_QR_DATA");
                call.resolve(ret);
                return;
            }
            if (!UpiPaymentHelper.isValidPngBytes(bytes)) {
                ret.put("launched", false);
                ret.put("reason", "INVALID_PNG");
                call.resolve(ret);
                return;
            }
            File cacheFile = getCacheQrFile();
            try (FileOutputStream out = new FileOutputStream(cacheFile, false)) {
                out.write(bytes);
                out.flush();
            }
        } catch (Exception ignored) {
            ret.put("launched", false);
            ret.put("reason", "QR_WRITE_FAILED");
            call.resolve(ret);
            return;
        }

        Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            ret.put("launched", false);
            ret.put("reason", "NO_ACTIVITY");
            call.resolve(ret);
            return;
        }

        activity.runOnUiThread(() -> {
            JSObject result = new JSObject();
            try {
                File cacheFile = getCacheQrFile();
                String authority = getContext().getPackageName() + ".fileprovider";
                Uri contentUri = FileProvider.getUriForFile(getContext(), authority, cacheFile);

                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("image/png");
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.setClipData(ClipData.newRawUri("Save365 QR", contentUri));
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                PackageManager pm = activity.getPackageManager();
                if (preferredPackage != null && !preferredPackage.isEmpty()) {
                    shareIntent.setPackage(preferredPackage);
                    if (shareIntent.resolveActivity(pm) != null) {
                        activity.startActivity(shareIntent);
                        result.put("launched", true);
                        call.resolve(result);
                        return;
                    }
                    // Preferred app does not register an image/png share target; fall back to chooser
                    shareIntent.setPackage(null);
                }

                Intent chooser = Intent.createChooser(shareIntent, "Scan & pay with UPI app");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(chooser);
                result.put("launched", true);
                call.resolve(result);
            } catch (ActivityNotFoundException e) {
                result.put("launched", false);
                result.put("reason", "NO_SHARE_TARGET");
                call.resolve(result);
            } catch (SecurityException e) {
                result.put("launched", false);
                result.put("reason", "SECURITY_EXCEPTION");
                call.resolve(result);
            } catch (Exception e) {
                result.put("launched", false);
                result.put("reason", "LAUNCH_FAILED");
                call.resolve(result);
            }
        });
    }

    @PluginMethod
    public void openUpiPayment(PluginCall call) {
        JSObject ret = new JSObject();
        String rawVpa = call.getString("vpa");
        String preferredPackage = call.getString("preferredPackage");

        Double amountDouble = call.getDouble("amount");
        if (
            amountDouble == null ||
            Double.isNaN(amountDouble) ||
            Double.isInfinite(amountDouble) ||
            amountDouble != Math.rint(amountDouble)
        ) {
            ret.put("launched", false);
            ret.put("reason", "INVALID_AMOUNT");
            call.resolve(ret);
            return;
        }
        int amount = amountDouble.intValue();
        Uri upiUri = UpiPaymentHelper.buildMinimalUpiUri(rawVpa, amount);
        if (upiUri == null) {
            ret.put("launched", false);
            ret.put("reason", "INVALID_INPUT");
            call.resolve(ret);
            return;
        }

        if (preferredPackage != null && !preferredPackage.isEmpty()) {
            if (!UpiPaymentHelper.isValidPackageName(preferredPackage)) {
                ret.put("launched", false);
                ret.put("reason", "INVALID_PACKAGE");
                call.resolve(ret);
                return;
            }
        }

        Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            ret.put("launched", false);
            ret.put("reason", "NO_ACTIVITY");
            call.resolve(ret);
            return;
        }

        activity.runOnUiThread(() -> {
            JSObject result = new JSObject();
            try {
                PackageManager pm = activity.getPackageManager();
                Intent intent = new Intent(Intent.ACTION_VIEW, upiUri);

                if (preferredPackage != null && !preferredPackage.isEmpty()) {
                    intent.setPackage(preferredPackage);
                    if (intent.resolveActivity(pm) == null) {
                        result.put("launched", false);
                        result.put("reason", "PREFERRED_APP_UNAVAILABLE");
                        call.resolve(result);
                        return;
                    }
                    activity.startActivity(intent);
                    result.put("launched", true);
                    call.resolve(result);
                    return;
                }

                List<ResolveInfo> handlers = pm.queryIntentActivities(intent, 0);
                if (handlers == null || handlers.isEmpty()) {
                    result.put("launched", false);
                    result.put("reason", "NO_UPI_APP");
                    call.resolve(result);
                    return;
                }
                Intent chooser = Intent.createChooser(intent, "Pay with UPI");
                activity.startActivity(chooser);
                result.put("launched", true);
                call.resolve(result);
            } catch (ActivityNotFoundException e) {
                result.put("launched", false);
                result.put("reason", "NO_UPI_APP");
                call.resolve(result);
            } catch (SecurityException e) {
                result.put("launched", false);
                result.put("reason", "SECURITY_EXCEPTION");
                call.resolve(result);
            } catch (Exception e) {
                result.put("launched", false);
                result.put("reason", "LAUNCH_FAILED");
                call.resolve(result);
            }
        });
    }

    @PluginMethod
    public void exportBackup(PluginCall call) {
        String filename = call.getString("filename", "save365-backup.json");
        String content = call.getString("content");
        if (content == null) {
            call.reject("Missing backup content");
            return;
        }
        pendingExportContent = content;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "handleExportResult");
    }

    @ActivityCallback
    private void handleExportResult(PluginCall call, ActivityResult result) {
        String content = pendingExportContent;
        pendingExportContent = null;
        if (call == null) return;

        JSObject ret = new JSObject();
        if (
            result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null ||
            result.getData().getData() == null ||
            content == null
        ) {
            ret.put("saved", false);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Uri uri = result.getData().getData();
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) {
                call.reject("Could not open destination file.");
                return;
            }
            out.write(content.getBytes(StandardCharsets.UTF_8));
            out.flush();
            ret.put("saved", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to write backup file.", e);
        }
    }

    @PluginMethod
    public void importBackup(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "application/json", "text/plain" });
        startActivityForResult(call, intent, "handleImportResult");
    }

    @ActivityCallback
    private void handleImportResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        if (
            result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null ||
            result.getData().getData() == null
        ) {
            ret.put("content", JSObject.NULL);
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Uri uri = result.getData().getData();
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) {
                call.reject("Could not open selected file.");
                return;
            }
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(chunk)) != -1) {
                total += read;
                if (total > MAX_IMPORT_BYTES) {
                    call.reject("Backup file is too large (max 2 MB).");
                    return;
                }
                buffer.write(chunk, 0, read);
            }
            ret.put("content", buffer.toString(StandardCharsets.UTF_8.name()));
            ret.put("cancelled", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to read backup file.", e);
        }
    }
}
