package com.salista.app;

import static org.junit.Assert.*;

import android.os.SystemClock;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SalistaNavigationTest {
    @Test
    public void launchAndOpenSignIn() throws Exception {
        assertEquals("com.salista.app", InstrumentationRegistry.getInstrumentation()
                .getTargetContext().getPackageName());
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            awaitPage(app, "!!document.querySelector('a[href=\"/onboarding\"]')");
            awaitPage(app, "(() => { const button = Array.from(document.querySelectorAll('button'))"
                    + ".find(b => b.textContent.trim() === 'Sign In');"
                    + "if (button) button.click(); return !!button; })()");
            awaitPage(app, "location.pathname === '/signin' && !!document.querySelector('#signin-email')");
        }
    }

    private static void awaitPage(ActivityScenario<MainActivity> app, String expression) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 10000;
        while (SystemClock.elapsedRealtime() < deadline) {
            ArrayBlockingQueue<String> value = new ArrayBlockingQueue<>(1);
            app.onActivity(activity -> {
                WebView view = activity.getBridge().getWebView();
                view.evaluateJavascript(expression, value::offer);
            });
            if ("true".equals(value.poll(2, TimeUnit.SECONDS))) return;
            SystemClock.sleep(100);
        }
        fail("WebView timed out waiting for " + expression);
    }
}
