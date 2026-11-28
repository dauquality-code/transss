import type { AppSettings, GeminiModelInfo } from '../types';

export interface GeneratedAndroidFile {
  path: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'markdown';
  description: string;
  content: string;
}

export function escapeKotlinString(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n');
}

export function hexToAndroidColorLiteral(hex: string): string {
  const cleaned = hex.replace('#', '').trim().toUpperCase();
  if (/^[0-9A-F]{6}$/.test(cleaned)) {
    return `0xFF${cleaned}.toInt()`;
  }
  return '0xFF111827.toInt()';
}

export function generateAndroidProjectFiles(
  settings: AppSettings,
  models: GeminiModelInfo[]
): GeneratedAndroidFile[] {
  const modelIds = models.map((m) => m.id);
  const orderedModelList = [
    settings.selectedModelId,
    ...modelIds.filter((id) => id !== settings.selectedModelId),
  ].filter(Boolean);

  const safePrompt = escapeKotlinString(settings.prompt);
  const dotColorHex = settings.dot.color;
  const boxColorHex = settings.answerBox.boxColor;
  const textColorHex = settings.answerBox.textColor;

  // Export only user-entered keys into Android AppConfig (never any server secret)
  const keyLiterals =
    settings.apiKeys.length > 0
      ? settings.apiKeys
          .map((k) => `        "${escapeKotlinString(k.key)}"`)
          .join(',\n')
      : '        // Thêm danh sách Gemini API Key của bạn vào đây (hoặc nhập trực tiếp trong màn hình Cài đặt app)';

  const modelLiterals = orderedModelList
    .map((m) => `        "${escapeKotlinString(m)}"`)
    .join(',\n');

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="false"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.Material3.DayNight.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".FloatingDotService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="mediaProjection" />
    </application>
</manifest>
`;

  const appConfigKt = `package com.dotsolve.quizoverlay

/**
 * Cấu hình mặc định được xuất từ DotSolve Studio.
 * Người dùng có thể chỉnh trực tiếp trên ứng dụng Android và lưu vào EncryptedSharedPreferences.
 */
data class OverlayDotConfig(
    val colorHex: String = "${escapeKotlinString(dotColorHex)}",
    val colorInt: Int = ${hexToAndroidColorLiteral(dotColorHex)},
    val sizeDp: Int = ${settings.dot.sizeDp},
    val opacityPercent: Int = ${settings.dot.opacity}, // 0..100
    val longPressMs: Long = ${settings.dot.longPressMs}L,
    val autoClearCacheAfterSend: Boolean = ${settings.dot.autoClearCacheAfterSend}
)

data class AnswerBoxConfig(
    val widthDp: Int = ${settings.answerBox.widthDp},
    val heightDp: Int = ${settings.answerBox.heightDp},
    val boxColorHex: String = "${escapeKotlinString(boxColorHex)}",
    val boxColorInt: Int = ${hexToAndroidColorLiteral(boxColorHex)},
    val boxOpacityPercent: Int = ${settings.answerBox.boxOpacity}, // 0..100
    val hideBoxFrame: Boolean = ${settings.answerBox.hideBoxFrame}, // true = ẩn khung vuông, chỉ hiện chữ
    val textColorHex: String = "${escapeKotlinString(textColorHex)}",
    val textColorInt: Int = ${hexToAndroidColorLiteral(textColorHex)},
    val textOpacityPercent: Int = ${settings.answerBox.textOpacity}, // 0..100
    val fontSizeSp: Float = ${settings.answerBox.fontSizeSp}f
)

object AppDefaults {
    val dotConfig = OverlayDotConfig()
    val answerBoxConfig = AnswerBoxConfig()

    val defaultPrompt: String = "${safePrompt}"

    val rotationStrategy: String = "${settings.rotationStrategy}"
    val autoFallbackModel: Boolean = ${settings.autoFallbackModel}

    val initialApiKeys: List<String> = listOf(
${keyLiterals}
    )

    val prioritizedTextModels: List<String> = listOf(
${modelLiterals}
    )
}
`;

  const floatingDotServiceKt = `package com.dotsolve.quizoverlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs

/**
 * Foreground Service hiển thị:
 * 1. Biểu tượng chấm tròn đơn sắc nổi (chạm 1 lần chụp ảnh lưu cache, chạm 2 lần xem log đáp án, đè giữ gửi Gemini).
 * 2. Khung vuông đáp án nổi (vuốt dọc để xem nhiều đáp án, tùy chỉnh kích thước, độ mờ, hoặc ẩn khung chỉ để lại chữ).
 */
class FloatingDotService : Service() {

    private lateinit var windowManager: WindowManager
    private lateinit var captureManager: ScreenCaptureManager
    private lateinit var geminiClient: GeminiRotationClient

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mainHandler = Handler(Looper.getMainLooper())

    private var dotView: View? = null
    private var dotParams: WindowManager.LayoutParams? = null

    private var answerContainer: FrameLayout? = null
    private var answerTextView: TextView? = null
    private var answerParams: WindowManager.LayoutParams? = null
    private var answerResizeHandle: View? = null

    private var dotConfig = AppDefaults.dotConfig
    private var answerConfig = AppDefaults.answerBoxConfig
    private var activePrompt = AppDefaults.defaultPrompt

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        captureManager = ScreenCaptureManager(this)
        geminiClient = GeminiRotationClient(
            initialKeys = AppDefaults.initialApiKeys,
            initialModels = AppDefaults.prioritizedTextModels,
            roundRobin = AppDefaults.rotationStrategy == "round-robin",
            autoFallbackModel = AppDefaults.autoFallbackModel
        )
        startForegroundNotification()
        attachFloatingDot()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val resultCode = intent?.getIntExtra(EXTRA_PROJECTION_CODE, 0) ?: 0
        val projectionData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(EXTRA_PROJECTION_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_PROJECTION_DATA)
        }
        if (resultCode != 0 && projectionData != null) {
            captureManager.initializeProjection(resultCode, projectionData)
        }
        return START_STICKY
    }

    private fun startForegroundNotification() {
        val channelId = "dotsolve_overlay_channel"
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "DotSolve Overlay Service",
                NotificationManager.IMPORTANCE_LOW
            )
            nm.createNotificationChannel(channel)
        }
        val notification: Notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("DotSolve đang hoạt động")
            .setContentText("Chạm 1 lần chụp cache · Chạm 2 lần xem log · Đè giữ gửi Gemini")
            .setSmallIcon(android.R.drawable.ic_menu_camera)
            .setOngoing(true)
            .build()
        startForeground(101, notification)
    }

    private fun dpToPx(dp: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            dp.toFloat(),
            resources.displayMetrics
        ).toInt()

    private fun attachFloatingDot() {
        val sizePx = dpToPx(dotConfig.sizeDp)
        val dot = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(dotConfig.colorInt)
            }
            alpha = (dotConfig.opacityPercent.coerceIn(0, 100)) / 100f
        }

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val screenWidthPx = resources.displayMetrics.widthPixels
        val params = WindowManager.LayoutParams(
            sizePx,
            sizePx,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            // Dính sát mép phải màn hình (0px khoảng hở ở mọi kích cỡ)
            x = screenWidthPx - sizePx
            y = dpToPx(220)
        }

        var initialX = 0
        var initialY = 0
        var downRawX = 0f
        var downRawY = 0f
        var isDragging = false
        var longPressTriggered = false
        var lastTapTimeMs = 0L

        val singleTapRunnable = Runnable {
            handleSingleTapCaptureToCache()
        }

        val longPressRunnable = Runnable {
            if (!isDragging) {
                longPressTriggered = true
                mainHandler.removeCallbacks(singleTapRunnable)
                lastTapTimeMs = 0L
                handleLongPressSendToGemini()
            }
        }

        dot.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    downRawX = event.rawX
                    downRawY = event.rawY
                    isDragging = false
                    longPressTriggered = false
                    mainHandler.postDelayed(longPressRunnable, dotConfig.longPressMs)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downRawX).toInt()
                    val dy = (event.rawY - downRawY).toInt()
                    if (abs(dx) > 12 || abs(dy) > 12) {
                        isDragging = true
                        mainHandler.removeCallbacks(longPressRunnable)
                        mainHandler.removeCallbacks(singleTapRunnable)
                        lastTapTimeMs = 0L
                        params.x = initialX + dx
                        params.y = initialY + dy
                        windowManager.updateViewLayout(dot, params)
                    }
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    mainHandler.removeCallbacks(longPressRunnable)
                    if (isDragging) {
                        // Tự động hút dính sát mép trái hoặc mép phải màn hình không hở khoảng trống
                        val currentScreenWidth = resources.displayMetrics.widthPixels
                        params.x = if (params.x + sizePx / 2 < currentScreenWidth / 2) {
                            0
                        } else {
                            currentScreenWidth - sizePx
                        }
                        windowManager.updateViewLayout(dot, params)
                    } else if (!longPressTriggered && event.action == MotionEvent.ACTION_UP) {
                        val now = System.currentTimeMillis()
                        if (now - lastTapTimeMs <= DOUBLE_TAP_TIMEOUT_MS) {
                            mainHandler.removeCallbacks(singleTapRunnable)
                            lastTapTimeMs = 0L
                            showAnswerLogOverlay()
                        } else {
                            lastTapTimeMs = now
                            mainHandler.postDelayed(singleTapRunnable, DOUBLE_TAP_TIMEOUT_MS)
                        }
                    }
                    true
                }
                else -> false
            }
        }

        dotView = dot
        dotParams = params
        windowManager.addView(dot, params)
    }

    private fun handleSingleTapCaptureToCache() {
        // Nháy nhẹ độ mờ để xác nhận đã chụp ảnh vào cache
        dotView?.animate()?.scaleX(0.82f)?.scaleY(0.82f)?.setDuration(80)?.withEndAction {
            dotView?.animate()?.scaleX(1f)?.scaleY(1f)?.setDuration(100)?.start()
        }?.start()

        serviceScope.launch {
            captureManager.captureScreenToCache()
        }
    }

    private fun appendAnswerLog(answer: String) {
        val prefs = getSharedPreferences(PREFS_ANSWER_LOG, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_LOG_ITEMS, "[]") ?: "[]"
        val current = try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
        val time = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
        val updated = JSONArray()
        updated.put("#\${current.length() + 1} (\$time): \${answer.trim()}")
        for (i in 0 until minOf(current.length(), 99)) {
            updated.put(current.getString(i))
        }
        prefs.edit().putString(KEY_LOG_ITEMS, updated.toString()).apply()
    }

    private fun showAnswerLogOverlay() {
        val prefs = getSharedPreferences(PREFS_ANSWER_LOG, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_LOG_ITEMS, "[]") ?: "[]"
        val arr = try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
        val logText = if (arr.length() == 0) {
            "Chưa có log đáp án nào được lưu."
        } else {
            buildString {
                for (i in 0 until arr.length()) {
                    if (i > 0) append("\\n")
                    append(arr.getString(i))
                }
            }
        }
        showAnswerOverlay(logText)
    }

    private fun handleLongPressSendToGemini() {
        showAnswerOverlay("...")
        serviceScope.launch {
            val cachedFiles = captureManager.getCachedScreenshots()
            if (cachedFiles.isEmpty()) {
                val quickFile = captureManager.captureScreenToCache()
                if (quickFile == null) {
                    withContext(Dispatchers.Main) {
                        showAnswerOverlay("Chưa có ảnh trong cache")
                    }
                    return@launch
                }
            }
            val filesToSend = captureManager.getCachedScreenshots()
            val result = geminiClient.solveWithRotation(
                imageFiles = filesToSend,
                prompt = activePrompt
            )
            result.onSuccess { solved ->
                appendAnswerLog(solved)
                if (dotConfig.autoClearCacheAfterSend) {
                    captureManager.clearCache()
                }
            }
            withContext(Dispatchers.Main) {
                showAnswerOverlay(result.getOrElse { it.message ?: "Lỗi Gemini API" })
            }
        }
    }

    private fun showAnswerOverlay(answerText: String) {
        if (answerContainer == null) {
            val container = FrameLayout(this)
            val scrollView = ScrollView(this)
            val textView = TextView(this).apply {
                setPadding(dpToPx(10), dpToPx(8), dpToPx(10), dpToPx(8))
            }
            scrollView.addView(textView)
            container.addView(scrollView)

            val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_PHONE
            }

            val params = WindowManager.LayoutParams(
                dpToPx(answerConfig.widthDp),
                dpToPx(answerConfig.heightDp),
                overlayType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.START
                x = dpToPx(24)
                y = dpToPx(96)
            }

            // Chạm trực tiếp vào khung hoặc chữ đáp án để ẩn nhanh (không cần nút X)
            val hideOverlay = View.OnClickListener {
                container.visibility = View.GONE
            }
            container.setOnClickListener(hideOverlay)
            textView.setOnClickListener(hideOverlay)

            // Tay cầm kéo góc dưới bên phải để chỉnh kích cỡ khung đáp án chủ động
            val resizeHandle = View(this).apply {
                layoutParams = FrameLayout.LayoutParams(
                    dpToPx(24),
                    dpToPx(24),
                    Gravity.BOTTOM or Gravity.END
                )
            }
            var startResizeX = 0f
            var startResizeY = 0f
            var initialWidthPx = 0
            var initialHeightPx = 0
            resizeHandle.setOnTouchListener { _, event ->
                when (event.action) {
                    MotionEvent.ACTION_DOWN -> {
                        startResizeX = event.rawX
                        startResizeY = event.rawY
                        initialWidthPx = params.width
                        initialHeightPx = params.height
                        true
                    }
                    MotionEvent.ACTION_MOVE -> {
                        val dx = (event.rawX - startResizeX).toInt()
                        val dy = (event.rawY - startResizeY).toInt()
                        params.width = (initialWidthPx + dx).coerceIn(dpToPx(90), dpToPx(300))
                        params.height = (initialHeightPx + dy).coerceIn(dpToPx(44), dpToPx(240))
                        windowManager.updateViewLayout(container, params)
                        true
                    }
                    else -> true
                }
            }
            container.addView(resizeHandle)

            answerContainer = container
            answerTextView = textView
            answerParams = params
            answerResizeHandle = resizeHandle
            windowManager.addView(container, params)
        }

        val container = answerContainer ?: return
        val tv = answerTextView ?: return

        if (answerConfig.hideBoxFrame) {
            // Chế độ ẩn khung vuông: nền trong suốt hoàn toàn, ẩn tay cầm kéo, chỉ giữ lại chữ
            container.background = null
            answerResizeHandle?.visibility = View.GONE
        } else {
            answerResizeHandle?.visibility = View.VISIBLE
            val boxAlpha = ((answerConfig.boxOpacityPercent.coerceIn(0, 100) / 100f) * 255).toInt()
            val bgColorWithAlpha = Color.argb(
                boxAlpha,
                Color.red(answerConfig.boxColorInt),
                Color.green(answerConfig.boxColorInt),
                Color.blue(answerConfig.boxColorInt)
            )
            container.background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dpToPx(12).toFloat()
                setColor(bgColorWithAlpha)
            }
        }

        val textAlpha = ((answerConfig.textOpacityPercent.coerceIn(0, 100) / 100f) * 255).toInt()
        val textColorWithAlpha = Color.argb(
            textAlpha,
            Color.red(answerConfig.textColorInt),
            Color.green(answerConfig.textColorInt),
            Color.blue(answerConfig.textColorInt)
        )
        tv.setTextColor(textColorWithAlpha)
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, answerConfig.fontSizeSp)
        tv.text = answerText
        container.visibility = View.VISIBLE
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
        dotView?.let { windowManager.removeView(it) }
        answerContainer?.let { windowManager.removeView(it) }
        captureManager.release()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val EXTRA_PROJECTION_CODE = "extra_projection_code"
        const val EXTRA_PROJECTION_DATA = "extra_projection_data"
        const val PREFS_ANSWER_LOG = "dotsolve_answer_log"
        const val KEY_LOG_ITEMS = "answer_log_items"
        const val DOUBLE_TAP_TIMEOUT_MS = 280L
    }
}
`;

  const screenCaptureManagerKt = `package com.dotsolve.quizoverlay

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.util.DisplayMetrics
import android.view.WindowManager
import java.io.File
import java.io.FileOutputStream

/**
 * Quản lý MediaProjection để chụp màn hình và lưu ảnh nén JPEG vào cacheDir.
 */
class ScreenCaptureManager(private val context: Context) {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null

    private val cacheFolder: File by lazy {
        File(context.cacheDir, "quiz_screenshots").apply { mkdirs() }
    }

    fun initializeProjection(resultCode: Int, data: Intent) {
        val manager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        mediaProjection = manager.getMediaProjection(resultCode, data)

        val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealMetrics(metrics)

        val width = metrics.widthPixels
        val height = metrics.heightPixels
        val density = metrics.densityDpi

        imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        virtualDisplay = mediaProjection?.createVirtualDisplay(
            "DotSolveCapture",
            width,
            height,
            density,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader?.surface,
            null,
            null
        )
    }

    fun captureScreenToCache(): File? {
        val image = imageReader?.acquireLatestImage() ?: return null
        return try {
            val plane = image.planes[0]
            val buffer = plane.buffer
            val pixelStride = plane.pixelStride
            val rowStride = plane.rowStride
            val rowPadding = rowStride - pixelStride * image.width

            val rawBitmap = Bitmap.createBitmap(
                image.width + rowPadding / pixelStride,
                image.height,
                Bitmap.Config.ARGB_8888
            )
            rawBitmap.copyPixelsFromBuffer(buffer)
            val cropped = Bitmap.createBitmap(rawBitmap, 0, 0, image.width, image.height)
            rawBitmap.recycle()

            val outFile = File(cacheFolder, "frame_\${System.currentTimeMillis()}.jpg")
            FileOutputStream(outFile).use { stream ->
                cropped.compress(Bitmap.CompressFormat.JPEG, 85, stream)
            }
            cropped.recycle()
            outFile
        } finally {
            image.close()
        }
    }

    fun getCachedScreenshots(): List<File> =
        cacheFolder.listFiles()?.sortedBy { it.lastModified() } ?: emptyList()

    fun clearCache() {
        cacheFolder.listFiles()?.forEach { it.delete() }
    }

    fun release() {
        virtualDisplay?.release()
        imageReader?.close()
        mediaProjection?.stop()
    }
}
`;

  const geminiRotationClientKt = `package com.dotsolve.quizoverlay

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Quản lý xoay vòng nhiều Gemini API Key (Round-Robin + Cooldown 429),
 * tự động cập nhật danh sách model từ API Key và ưu tiên các model trả lời text
 * khi tự động chuyển đổi do hết quota.
 */
class GeminiRotationClient(
    initialKeys: List<String>,
    initialModels: List<String>,
    private val roundRobin: Boolean = true,
    private val autoFallbackModel: Boolean = true
) {
    private val apiKeys = initialKeys.toMutableList()
    private val keyCooldownUntil = mutableMapOf<String, Long>()
    private var modelPriorityList = initialModels.toMutableList()
    private var keyCursor = 0

    private val excludedPatterns = listOf(
        "embedding", "imagen", "veo", "lyria", "-tts",
        "transcribe", "live", "native-audio", "-image", "1.5", "2.0"
    )

    /**
     * Tự động tải danh sách model từ API Key đang hoạt động, lọc và ưu tiên model trả lời text.
     */
    fun refreshModelsFromKey(apiKey: String): List<String> {
        val url = URL("https://generativelanguage.googleapis.com/v1beta/models?key=\$apiKey")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 12_000
            readTimeout = 15_000
        }
        if (conn.responseCode !in 200..299) return modelPriorityList

        val body = conn.inputStream.bufferedReader().readText()
        val json = JSONObject(body)
        val arr = json.optJSONArray("models") ?: return modelPriorityList

        val candidates = mutableListOf<Pair<String, Int>>()
        for (i in 0 until arr.length()) {
            val item = arr.getJSONObject(i)
            val id = item.optString("name").removePrefix("models/")
            val methods = item.optJSONArray("supportedGenerationMethods")?.toString().orEmpty()
            if (!id.contains("gemini", ignoreCase = true)) continue
            if (!methods.contains("generateContent")) continue
            if (excludedPatterns.any { id.contains(it, ignoreCase = true) }) continue

            val score = when {
                id == "gemini-4-hydrogen" -> 100
                id.contains("flash-lite") -> 95
                id.contains("flash") || id.contains("hydrogen") -> 90
                id.contains("pro") || id.contains("neon") -> 80
                else -> 65
            }
            candidates.add(id to score)
        }

        if (candidates.isNotEmpty()) {
            modelPriorityList = candidates
                .sortedByDescending { it.second }
                .map { it.first }
                .distinct()
                .toMutableList()
        }
        return modelPriorityList
    }

    fun solveWithRotation(imageFiles: List<File>, prompt: String): Result<String> {
        val now = System.currentTimeMillis()
        val activeKeys = apiKeys.filter { (keyCooldownUntil[it] ?: 0L) <= now }
        if (activeKeys.isEmpty()) {
            return Result.failure(IllegalStateException("Chưa có API Key hợp lệ hoặc tất cả key đang cooldown 429."))
        }

        val startIndex = if (roundRobin) keyCursor % activeKeys.size else 0
        val rotatedKeys = activeKeys.drop(startIndex) + activeKeys.take(startIndex)
        if (roundRobin) {
            keyCursor = (startIndex + 1) % activeKeys.size
        }

        val modelsToTry = if (autoFallbackModel) modelPriorityList else listOf(modelPriorityList.first())
        var lastError: Throwable = IllegalStateException("Không thể nhận đáp án từ Gemini.")

        for (modelId in modelsToTry) {
            for (apiKey in rotatedKeys) {
                try {
                    val answer = callGenerateContent(apiKey, modelId, imageFiles, prompt)
                    return Result.success(answer)
                } catch (e: QuotaExceededException) {
                    // Đánh dấu key tạm nghỉ 60 giây và xoay sang key / model tiếp theo
                    keyCooldownUntil[apiKey] = System.currentTimeMillis() + 60_000L
                    lastError = e
                } catch (e: ModelNotFoundException) {
                    lastError = e
                    break // Chuyển ngay sang model dự phòng kế tiếp
                } catch (e: Exception) {
                    lastError = e
                }
            }
        }
        return Result.failure(lastError)
    }

    private fun callGenerateContent(
        apiKey: String,
        modelId: String,
        imageFiles: List<File>,
        prompt: String
    ): String {
        val parts = JSONArray()
        for (file in imageFiles) {
            val base64 = Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)
            parts.put(
                JSONObject().put(
                    "inlineData",
                    JSONObject()
                        .put("mimeType", "image/jpeg")
                        .put("data", base64)
                )
            )
        }
        parts.put(JSONObject().put("text", prompt))

        val payload = JSONObject().put(
            "contents",
            JSONArray().put(JSONObject().put("parts", parts))
        )

        val endpoint = "https://generativelanguage.googleapis.com/v1beta/models/\$modelId:generateContent?key=\$apiKey"
        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            connectTimeout = 15_000
            readTimeout = 30_000
        }
        conn.outputStream.use { it.write(payload.toString().toByteArray()) }

        val code = conn.responseCode
        if (code == 429) throw QuotaExceededException("Quota 429 trên model \$modelId")
        if (code == 404) throw ModelNotFoundException("Model \$modelId không tồn tại (404)")
        if (code !in 200..299) {
            val errBody = conn.errorStream?.bufferedReader()?.readText().orEmpty()
            throw IllegalStateException("HTTP \$code: \$errBody")
        }

        val resp = JSONObject(conn.inputStream.bufferedReader().readText())
        val text = resp.optJSONArray("candidates")
            ?.optJSONObject(0)
            ?.optJSONObject("content")
            ?.optJSONArray("parts")
            ?.optJSONObject(0)
            ?.optString("text")
            ?.trim()

        return text?.takeIf { it.isNotEmpty() } ?: "Không có đáp án."
    }

    class QuotaExceededException(msg: String) : Exception(msg)
    class ModelNotFoundException(msg: String) : Exception(msg)
}
`;

  const mainActivityKt = `package com.dotsolve.quizoverlay

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity

/**
 * Màn hình cấp quyền Overlay (SYSTEM_ALERT_WINDOW) và chụp màn hình (MediaProjection),
 * sau đó khởi chạy FloatingDotService.
 */
class MainActivity : AppCompatActivity() {

    private val projectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val serviceIntent = Intent(this, FloatingDotService::class.java).apply {
                putExtra(FloatingDotService.EXTRA_PROJECTION_CODE, result.resultCode)
                putExtra(FloatingDotService.EXTRA_PROJECTION_DATA, result.data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent)
            } else {
                startService(serviceIntent)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 72, 48, 48)
        }

        val title = TextView(this).apply {
            text = "DotSolve — Trợ lý Trắc nghiệm Nổi"
            textSize = 20f
        }

        val overlayBtn = Button(this).apply {
            text = "1. Cấp quyền hiển thị trên ứng dụng khác"
            setOnClickListener {
                if (!Settings.canDrawOverlays(this@MainActivity)) {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:\$packageName")
                    )
                    startActivity(intent)
                }
            }
        }

        val startBtn = Button(this).apply {
            text = "2. Cấp quyền chụp màn hình & Bật chấm tròn nổi"
            setOnClickListener {
                if (!Settings.canDrawOverlays(this@MainActivity)) return@setOnClickListener
                val pm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                projectionLauncher.launch(pm.createScreenCaptureIntent())
            }
        }

        val logStatusText = TextView(this).apply {
            textSize = 14f
            setPadding(0, 24, 0, 12)
        }

        fun refreshLogCount() {
            val prefs = getSharedPreferences(
                FloatingDotService.PREFS_ANSWER_LOG,
                Context.MODE_PRIVATE
            )
            val raw = prefs.getString(FloatingDotService.KEY_LOG_ITEMS, "[]") ?: "[]"
            val count = try {
                org.json.JSONArray(raw).length()
            } catch (_: Exception) {
                0
            }
            logStatusText.text = "Log đáp án đã lưu: \$count câu (chạm chấm tròn 2 lần để xem)"
        }

        val clearLogBtn = Button(this).apply {
            text = "3. Xoá log đáp án đã lưu"
            setOnClickListener {
                getSharedPreferences(
                    FloatingDotService.PREFS_ANSWER_LOG,
                    Context.MODE_PRIVATE
                ).edit().remove(FloatingDotService.KEY_LOG_ITEMS).apply()
                refreshLogCount()
            }
        }

        refreshLogCount()

        root.addView(title)
        root.addView(overlayBtn)
        root.addView(startBtn)
        root.addView(logStatusText)
        root.addView(clearLogBtn)
        setContentView(root)
    }
}
`;

  const buildGradle = `plugins {
    id("com.android.application") version "8.7.2"
    id("org.jetbrains.kotlin.android") version "2.0.21"
}

android {
    namespace = "com.dotsolve.quizoverlay"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.dotsolve.quizoverlay"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">DotSolve</string>
</resources>
`;

  const readmeMd = `# DotSolve Android Project

Dự án Android (Kotlin) được cấu hình sẵn từ **DotSolve Studio**:

- **Nút chấm tròn nổi đơn sắc**: Màu \`${dotColorHex}\`, kích thước \`${settings.dot.sizeDp}dp\`, độ mờ \`${settings.dot.opacity}%\`.
- **Thao tác**: Chạm 1 lần để chụp màn hình vào \`cacheDir/quiz_screenshots\`; đè giữ \`${settings.dot.longPressMs}ms\` để gửi toàn bộ ảnh cache lên Gemini.
- **Khung đáp án nổi**: \`${settings.answerBox.widthDp}dp × ${settings.answerBox.heightDp}dp\`, chế độ ẩn khung chỉ hiện chữ: \`${settings.answerBox.hideBoxFrame ? 'BẬT' : 'TẮT'}\`, màu chữ \`${textColorHex}\` (độ mờ \`${settings.answerBox.textOpacity}%\`).
- **Xoay vòng API Key & Model**: Chiến lược \`${settings.rotationStrategy}\`, tự động chuyển model text dự phòng khi hết quota 429.

## Hướng dẫn build APK trong Android Studio
1. Giải nén file \`.zip\` và mở thư mục bằng **Android Studio** (Ladybug / Koala trở lên).
2. Kiểm tra danh sách API Key trong \`app/src/main/java/com/dotsolve/quizoverlay/AppConfig.kt\`.
3. Chạy **Build > Build Bundle(s) / APK(s) > Build APK(s)** và cài lên điện thoại Android 8.0+ (API 26+).
`;

  return [
    {
      path: 'app/src/main/AndroidManifest.xml',
      language: 'xml',
      description: 'Khai báo quyền SYSTEM_ALERT_WINDOW, MediaProjection Foreground Service và Internet.',
      content: manifestXml,
    },
    {
      path: 'app/src/main/java/com/dotsolve/quizoverlay/AppConfig.kt',
      language: 'kotlin',
      description: 'Đồng bộ toàn bộ thông số chấm tròn, khung đáp án, prompt, model và key pool hiện tại.',
      content: appConfigKt,
    },
    {
      path: 'app/src/main/java/com/dotsolve/quizoverlay/FloatingDotService.kt',
      language: 'kotlin',
      description: 'Service hiển thị chấm tròn đơn sắc nổi, bắt chạm 1 lần / đè giữ và vẽ khung đáp án hoặc chỉ chữ.',
      content: floatingDotServiceKt,
    },
    {
      path: 'app/src/main/java/com/dotsolve/quizoverlay/ScreenCaptureManager.kt',
      language: 'kotlin',
      description: 'Chụp màn hình nền bằng MediaProjection và lưu ảnh JPEG vào thư mục cache.',
      content: screenCaptureManagerKt,
    },
    {
      path: 'app/src/main/java/com/dotsolve/quizoverlay/GeminiRotationClient.kt',
      language: 'kotlin',
      description: 'Xoay vòng nhiều API Key, tự cập nhật model từ key và ưu tiên chuyển model text khi dính quota 429.',
      content: geminiRotationClientKt,
    },
    {
      path: 'app/src/main/java/com/dotsolve/quizoverlay/MainActivity.kt',
      language: 'kotlin',
      description: 'Màn hình xin quyền hiển thị trên ứng dụng khác và quyền chụp màn hình.',
      content: mainActivityKt,
    },
    {
      path: 'app/build.gradle.kts',
      language: 'gradle',
      description: 'Cấu hình Gradle Android SDK 35 & Kotlin Coroutines.',
      content: buildGradle,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      language: 'xml',
      description: 'Tên ứng dụng hiển thị trên Android.',
      content: stringsXml,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Hướng dẫn build APK bằng Android Studio.',
      content: readmeMd,
    },
  ];
}
