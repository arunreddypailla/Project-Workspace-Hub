package org.companion.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

final class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            CheckInScheduler.restore(context);
        }
    }
}
