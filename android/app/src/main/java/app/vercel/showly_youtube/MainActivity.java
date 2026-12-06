package app.vercel.showly_youtube;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

public class MainActivity extends LauncherActivity {
    private static final String BASE_URL = "https://showly-youtube.vercel.app/";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override
    protected Uri getLaunchingUrl() {
        Intent intent = getIntent();
        if (intent != null && Intent.ACTION_SEND.equals(intent.getAction())) {
            String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (sharedText == null || sharedText.trim().isEmpty()) {
                sharedText = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            }
            if (sharedText != null && !sharedText.trim().isEmpty()) {
                return Uri.parse(BASE_URL + "?text=" + Uri.encode(sharedText.trim()));
            }
        }
        return super.getLaunchingUrl();
    }
}
