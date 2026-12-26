package com.pruthviraj141.save365;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.Window;
import androidx.activity.result.ActivityResult;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "Save365Native")
public class Save365NativePlugin extends Plugin {
    private static final int MAX_IMPORT_BYTES = 2 * 1024 * 1024;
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
        String bgColor = call.getString("bgColor", dark ? "#191B20" : "#F7F5F0");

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

