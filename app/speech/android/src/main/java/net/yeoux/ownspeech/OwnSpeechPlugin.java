package net.yeoux.ownspeech;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.Locale;

/**
 * Writes down what is said, on the phone itself. Android ends a part at every breath, and a long talk then starts the next one.
 * Everything here runs on the main thread.
 */
@CapacitorPlugin(name = "OwnSpeech", permissions = @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }))
public class OwnSpeechPlugin extends Plugin {

    private static final int SILENT_PARTS = 8;
    private static final long GOODBYE = 3000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable giveUp = () -> part(latest);
    private SpeechRecognizer recognizer;
    private boolean isLong;
    private boolean stopping;
    private String latest = "";
    private int silent;

    private boolean able() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
    }

    @PluginMethod
    public void able(PluginCall call) {
        JSObject answer = new JSObject();
        answer.put("hears", able());
        call.resolve(answer);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) open(call);
        else requestPermissionForAlias("mic", call, "asked");
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) open(call);
        else call.reject("Not allowed", "Denied");
    }

    private void open(PluginCall call) {
        main.post(() -> {
            if (recognizer != null) {
                call.reject("Still listening", "Busy");
                return;
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !able()) {
                call.reject("No recognition on this phone", "Failed");
                return;
            }
            isLong = Boolean.TRUE.equals(call.getBoolean("long", false));
            stopping = false;
            silent = 0;
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new Ears());
            listen();
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            if (recognizer != null && !stopping) {
                stopping = true;
                recognizer.stopListening();
                main.postDelayed(giveUp, GOODBYE);
            }
            call.resolve();
        });
    }

    private Intent wish() {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
    }

    private void listen() {
        latest = "";
        recognizer.startListening(wish());
    }

    /** One part is written down. A long talk goes on until he stops it or says nothing for a long time */
    private void part(String text) {
        if (recognizer == null) return;
        if (text.isEmpty()) silent++;
        else {
            silent = 0;
            JSObject said = new JSObject();
            said.put("text", text);
            notifyListeners("heard", said);
        }
        if (isLong && !stopping && silent < SILENT_PARTS) listen();
        else over("");
    }

    private void over(String why) {
        if (recognizer == null) return;
        main.removeCallbacks(giveUp);
        recognizer.destroy();
        recognizer = null;
        JSObject end = new JSObject();
        if (!why.isEmpty()) end.put("why", why);
        notifyListeners("over", end);
    }

    @Override
    protected void handleOnDestroy() {
        if (recognizer != null) recognizer.destroy();
        recognizer = null;
    }

    private static String best(Bundle results) {
        ArrayList<String> all = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return all == null || all.isEmpty() || all.get(0) == null ? "" : all.get(0);
    }

    private class Ears implements RecognitionListener {

        @Override
        public void onResults(Bundle results) {
            String text = best(results);
            part(text.isEmpty() ? latest : text);
        }

        @Override
        public void onPartialResults(Bundle results) {
            String text = best(results);
            if (!text.isEmpty()) latest = text;
        }

        @Override
        public void onError(int error) {
            if (recognizer == null) return;
            switch (error) {
                case SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> part(latest);
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> over("Denied");
                case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) recognizer.triggerModelDownload(wish());
                    over("Language");
                }
                default -> {
                    if (stopping || !latest.isEmpty()) {
                        stopping = true;
                        part(latest);
                    } else over("Failed");
                }
            }
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float rms) {}

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onEvent(int type, Bundle params) {}
    }
}
