package com.pruthviraj141.save365;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class Save365WidgetCompactProvider extends AppWidgetProvider {
    public static final String EXTRA_TAB = "extra_tab";

    @Override
    public void onUpdate(
        Context context,
        AppWidgetManager appWidgetManager,
        int[] appWidgetIds
    ) {
        updateWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action) ||
            Intent.ACTION_CONFIGURATION_CHANGED.equals(action)
        ) {
            refreshAll(context);
        }
    }

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(
            context,
            Save365WidgetCompactProvider.class
        );
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            updateWidgets(context, manager, ids);
        }
    }

    private static void updateWidgets(
        Context context,
        AppWidgetManager manager,
        int[] widgetIds
    ) {
        WidgetLedgerReader.Snapshot snap = WidgetLedgerReader.read(context);
        String primaryText = snap.completedCount > 0
            ? snap.completedCount + " / " + WidgetLedgerReader.TOTAL_BLOCKS
            : context.getString(R.string.widget_choose_amount);
        String secondaryText = snap.completedCount > 0
            ? context.getString(R.string.widget_saved_label)
            : context.getString(R.string.app_name);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        launchIntent.putExtra(EXTRA_TAB, "challenge");

        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            1001,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        for (int id : widgetIds) {
            RemoteViews views = new RemoteViews(
                context.getPackageName(),
                R.layout.widget_save365_compact
            );
            views.setTextViewText(R.id.widget_compact_value, primaryText);
            views.setTextViewText(R.id.widget_compact_label, secondaryText);
            views.setOnClickPendingIntent(R.id.widget_compact_root, pendingIntent);
            manager.updateAppWidget(id, views);
        }
    }
}

