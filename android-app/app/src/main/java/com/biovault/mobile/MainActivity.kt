package com.biovault.mobile

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.tts.TextToSpeech
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.Executors

enum class AppScreen {
    HOME, SIGNUP, LOGIN, REMOTE_PC, SERVER_SETTINGS, DASHBOARD
}

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {
    private var tts: TextToSpeech? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this, this)
        setContent {
            MaterialTheme(
                colorScheme = lightColorScheme(
                    primary = BrandTeal,
                    secondary = BrandCyan,
                    background = SurfaceCanvas,
                    surface = Color.White,
                    onBackground = InkPrimary
                )
            ) {
                BioVaultAndroidApp(onSpeak = { text ->
                    tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "bv_prompt")
                })
            }
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.language = Locale("ur", "PK")
        }
    }

    override fun onDestroy() {
        tts?.shutdown()
        super.onDestroy()
    }
}

private fun formatCnicDigits(raw: String): String {
    val d = raw.filter(Char::isDigit).take(13)
    return when {
        d.length <= 5 -> d
        d.length <= 12 -> "${d.substring(0, 5)}-${d.substring(5)}"
        else -> "${d.substring(0, 5)}-${d.substring(5, 12)}-${d.substring(12)}"
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BioVaultAndroidApp(onSpeak: (String) -> Unit) {
    val context = LocalContext.current
    val api = remember { BioApiClient(context) }

    var screen by remember { mutableStateOf(AppScreen.HOME) }
    var activeUser by remember { mutableStateOf<JSONObject?>(null) }
    var hasCameraPerm by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
    }

    val camLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasCameraPerm = granted
    }

    LaunchedEffect(Unit) {
        if (!hasCameraPerm) {
            camLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    Scaffold(
        topBar = {
            Surface(
                color = Color.White,
                shadowElevation = 2.dp
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .height(62.dp)
                        .padding(horizontal = 18.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.clickable { screen = AppScreen.HOME }
                    ) {
                        BioVaultLogoBadge(36.dp)
                        Column {
                            Text(
                                "BioVault",
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 18.sp,
                                color = BrandTeal
                            )
                            Text(
                                "Biometric Identity Suite",
                                fontSize = 10.sp,
                                color = InkMuted
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = SurfaceField,
                            border = androidx.compose.foundation.BorderStroke(1.dp, BorderHairline),
                            modifier = Modifier.clickable { screen = AppScreen.SERVER_SETTINGS }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Default.Settings, contentDescription = "Server Settings", tint = BrandTeal, modifier = Modifier.size(16.dp))
                                Text("Server", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = InkPrimary)
                            }
                        }
                    }
                }
            }
        },
        containerColor = SurfaceCanvas
    ) { padding ->
        Box(modifier = Modifier.padding(padding).fillMaxSize()) {
            when (screen) {
                AppScreen.HOME -> HomeScreen(
                    serverUrl = api.getServerUrl(),
                    onNavigate = { screen = it }
                )
                AppScreen.SERVER_SETTINGS -> ServerSettingsScreen(
                    api = api,
                    onBack = { screen = AppScreen.HOME }
                )
                AppScreen.SIGNUP -> SignUpScreen(
                    api = api,
                    hasCamera = hasCameraPerm,
                    onSpeak = onSpeak,
                    onSuccess = { userJson ->
                        activeUser = userJson
                        screen = AppScreen.DASHBOARD
                    },
                    onBack = { screen = AppScreen.HOME }
                )
                AppScreen.LOGIN -> LoginScreen(
                    api = api,
                    hasCamera = hasCameraPerm,
                    onSpeak = onSpeak,
                    onSuccess = { userJson ->
                        activeUser = userJson
                        screen = AppScreen.DASHBOARD
                    },
                    onBack = { screen = AppScreen.HOME }
                )
                AppScreen.REMOTE_PC -> RemoteApprovalScreen(
                    api = api,
                    hasCamera = hasCameraPerm,
                    onBack = { screen = AppScreen.HOME }
                )
                AppScreen.DASHBOARD -> DashboardScreen(
                    user = activeUser,
                    onLogout = {
                        activeUser = null
                        screen = AppScreen.HOME
                    }
                )
            }
        }
    }
}

@Composable
fun HomeScreen(serverUrl: String, onNavigate: (AppScreen) -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Dark Oceanic Hero Identity Card
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(
                    Brush.linearGradient(
                        colors = listOf(BrandDeep, BrandTeal, Color(0xFF13768E))
                    )
                )
                .padding(22.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    BioVaultLogoBadge(48.dp)
                    Column {
                        Text(
                            "Zero-Trust Biometric Terminal",
                            fontSize = 19.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text(
                            "Face Liveness · Backlight Finger 0.00 · 6-Box PIN",
                            fontSize = 11.sp,
                            color = Color(0xFFAEEBF0)
                        )
                    }
                }
                Text(
                    "Connected to Termux / Cloud Server via $serverUrl",
                    fontSize = 12.sp,
                    color = Color.White.copy(alpha = 0.85f),
                    fontFamily = FontFamily.Monospace
                )
            }
        }

        BioCard {
            Text("Start Authentication", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
            BioPrimaryButton(
                text = "Create Account (Face + 4 Fingers + Thumbs)",
                onClick = { onNavigate(AppScreen.SIGNUP) },
                containerColor = BrandOrange
            )
            OutlinedButton(
                onClick = { onNavigate(AppScreen.LOGIN) },
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(14.dp),
                border = androidx.compose.foundation.BorderStroke(1.2.dp, BorderHairline)
            ) {
                Icon(Icons.Default.Fingerprint, contentDescription = null, tint = BrandTeal, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Login (Biometric + 6-Digit PIN)", color = BrandTeal, fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = { onNavigate(AppScreen.REMOTE_PC) },
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(14.dp),
                border = androidx.compose.foundation.BorderStroke(1.2.dp, BorderHairline)
            ) {
                Icon(Icons.Default.Laptop, contentDescription = null, tint = BrandTeal, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Approve Remote PC Login", color = BrandTeal, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
fun ServerSettingsScreen(api: BioApiClient, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var urlText by remember { mutableStateOf(api.getServerUrl()) }
    var statusText by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        BioCard {
            Text("Termux / Server Link Settings", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
            Text(
                "Paste the Wi-Fi LAN URL printed by scripts/termux-setup.sh (e.g. http://192.168.1.15:3000) or your Railway URL.",
                fontSize = 13.sp,
                color = InkMuted
            )

            BioField(
                label = "Backend Server URL",
                value = urlText,
                onValueChange = { urlText = it },
                placeholder = "http://192.168.1.15:3000",
                leadingIcon = Icons.Default.Wifi,
                keyboardType = KeyboardType.Uri,
                mono = true
            )

            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(
                    onClick = onBack,
                    modifier = Modifier.height(50.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text("Back", color = InkMuted, fontWeight = FontWeight.SemiBold)
                }
                BioPrimaryButton(
                    text = "Save & Test Link",
                    onClick = {
                        api.saveServerUrl(urlText)
                        scope.launch {
                            val res = api.checkHealth()
                            statusText = res.fold(
                                onSuccess = { "Connected: $it" },
                                onFailure = { "Error: ${it.message}" }
                            )
                        }
                    },
                    containerColor = BrandTeal,
                    modifier = Modifier.weight(1f)
                )
            }

            statusText?.let {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (it.startsWith("Connected")) Color(0xFFE8F8F0) else Color(0xFFFDF0F0),
                    border = androidx.compose.foundation.BorderStroke(
                        1.dp,
                        if (it.startsWith("Connected")) SignalGreen.copy(alpha = 0.35f) else SignalRed.copy(alpha = 0.35f)
                    )
                ) {
                    Text(
                        it,
                        color = if (it.startsWith("Connected")) SignalGreen else SignalRed,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }
        }
    }
}

@Composable
fun CameraPreviewBox(
    useFrontCamera: Boolean,
    enableTorch: Boolean,
    analyzer: ImageAnalysis.Analyzer,
    modifier: Modifier = Modifier
) {
    val lifecycleOwner = LocalLifecycleOwner.current
    val executor = remember { Executors.newSingleThreadExecutor() }
    var boundCamera by remember { mutableStateOf<Camera?>(null) }

    LaunchedEffect(boundCamera, enableTorch, useFrontCamera) {
        val cam = boundCamera ?: return@LaunchedEffect
        if (cam.cameraInfo.hasFlashUnit()) {
            cam.cameraControl.enableTorch(enableTorch && !useFrontCamera)
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            boundCamera?.let { cam ->
                if (cam.cameraInfo.hasFlashUnit()) {
                    cam.cameraControl.enableTorch(false)
                }
            }
        }
    }

    key(useFrontCamera) {
        AndroidView(
            factory = { ctx ->
                val previewView = PreviewView(ctx)
                val providerFuture = ProcessCameraProvider.getInstance(ctx)
                providerFuture.addListener({
                    val provider = providerFuture.get()
                    val preview = Preview.Builder().build().also {
                        it.setSurfaceProvider(previewView.surfaceProvider)
                    }
                    val analysis = ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build()
                        .also { it.setAnalyzer(executor, analyzer) }

                    val selector = if (useFrontCamera) {
                        CameraSelector.DEFAULT_FRONT_CAMERA
                    } else {
                        CameraSelector.DEFAULT_BACK_CAMERA
                    }

                    provider.unbindAll()
                    val cam = provider.bindToLifecycle(lifecycleOwner, selector, preview, analysis)
                    boundCamera = cam
                    if (cam.cameraInfo.hasFlashUnit()) {
                        cam.cameraControl.enableTorch(enableTorch && !useFrontCamera)
                    }
                }, ContextCompat.getMainExecutor(ctx))
                previewView
            },
            modifier = modifier
        )
    }
}

@Composable
fun SignUpScreen(
    api: BioApiClient,
    hasCamera: Boolean,
    onSpeak: (String) -> Unit,
    onSuccess: (JSONObject) -> Unit,
    onBack: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var step by remember { mutableStateOf(0) } // 0=form, 1=face, 2=fingers(4 sub-steps)
    var username by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var cnic by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    var faceVec by remember { mutableStateOf<List<Double>>(emptyList()) }
    var faceDetected by remember { mutableStateOf(false) }
    val fingerMap = remember { mutableStateMapOf<String, List<Double>>() }
    var fingerIdx by remember { mutableStateOf(0) }
    val fingerSlots = listOf("rightFour", "leftFour", "rightThumb", "leftThumb")

    var livenessIdx by remember { mutableStateOf(0) }
    val livenessPrompts = listOf("Look straight", "Turn left", "Turn right", "Look up", "Look down", "Blink eyes")
    var distanceState by remember {
        mutableStateOf(
            FingerDistanceState(
                offset = 0.0,
                displayText = "--",
                lockedGreen = false,
                tooClose = false,
                tooFar = false,
                noHand = true,
                blurry = false,
                slotAligned = listOf(false, false, false, false),
                embedding = emptyList()
            )
        )
    }
    var torchOn by remember { mutableStateOf(true) }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Stepper Strip
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("01. Info & PIN", "02. Face", "03. Fingers").forEachIndexed { idx, label ->
                val active = step == idx
                val done = step > idx
                Surface(
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                    color = when {
                        done -> Color(0xFFE8F8F0)
                        active -> Color.White
                        else -> Color.White.copy(alpha = 0.6f)
                    },
                    border = androidx.compose.foundation.BorderStroke(
                        1.2.dp,
                        when {
                            done -> SignalGreen.copy(alpha = 0.4f)
                            active -> BrandCyan
                            else -> BorderHairline
                        }
                    )
                ) {
                    Text(
                        label,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (done) SignalGreen else if (active) BrandTeal else InkMuted,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp)
                    )
                }
            }
        }

        errorMsg?.let {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFFDF0F0),
                border = androidx.compose.foundation.BorderStroke(1.dp, SignalRed.copy(alpha = 0.3f))
            ) {
                Text(it, color = SignalRed, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(12.dp))
            }
        }

        if (step == 0) {
            BioCard {
                Text("Create Biometric Account", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                BioField("Username", username, { username = it }, "ali_raza", Icons.Default.Person, required = true)
                BioField("Phone Number", phone, { phone = it }, "03001234567", Icons.Default.Phone, required = true, keyboardType = KeyboardType.Phone, mono = true)
                BioField("CNIC Number", cnic, { cnic = formatCnicDigits(it) }, "35202-1234567-1", Icons.Default.Badge, required = true, keyboardType = KeyboardType.Number, mono = true)
                BioField("Email (Optional)", email, { email = it }, "name@domain.com", Icons.Default.Email, keyboardType = KeyboardType.Email)
                BioField("Password (Optional)", password, { password = it }, "Backup recovery password", Icons.Default.Lock, isPassword = true)
                BioPinCells("Set 6-Digit Security PIN", pin, { pin = it }, required = true)
                BioPinCells("Confirm 6-Digit PIN", confirmPin, { confirmPin = it }, required = true)

                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(
                        onClick = onBack,
                        modifier = Modifier.height(52.dp),
                        shape = RoundedCornerShape(14.dp)
                    ) { Text("Back", color = InkMuted) }

                    BioPrimaryButton(
                        text = "Next: Face Verification",
                        onClick = {
                            if (username.length < 3 || phone.length < 10 || cnic.filter(Char::isDigit).length != 13 || pin.length != 6 || pin != confirmPin) {
                                errorMsg = "Complete Username, Phone, 13-digit CNIC, and matching 6-digit PIN."
                            } else {
                                errorMsg = null
                                step = 1
                                onSpeak(livenessPrompts[0])
                            }
                        },
                        containerColor = BrandOrange,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        } else if (step == 1 && hasCamera) {
            BioCard {
                Text("Face Liveness (${livenessIdx + 1}/6)", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                Text(livenessPrompts.getOrElse(livenessIdx) { "Captured" }, fontWeight = FontWeight.SemiBold, color = BrandTeal)

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(340.dp)
                        .clip(RoundedCornerShape(18.dp))
                        .background(BrandDeep)
                ) {
                    CameraPreviewBox(
                        useFrontCamera = true,
                        enableTorch = false,
                        analyzer = remember(livenessIdx) {
                            FaceLivenessAnalyzer { state ->
                                faceDetected = state.detected
                                if (state.detected && state.embedding.isNotEmpty()) {
                                    val ok = when (livenessIdx) {
                                        0 -> kotlin.math.abs(state.yaw) < 12f
                                        1 -> state.yaw < -12f
                                        2 -> state.yaw > 12f
                                        3 -> state.pitch > 10f
                                        4 -> state.pitch < -10f
                                        else -> state.blinkClosed
                                    }
                                    if (ok) {
                                        faceVec = state.embedding
                                        if (livenessIdx + 1 < livenessPrompts.size) {
                                            livenessIdx += 1
                                            onSpeak(livenessPrompts[livenessIdx])
                                        } else {
                                            step = 2
                                        }
                                    }
                                }
                            }
                        },
                        modifier = Modifier.fillMaxSize()
                    )
                    FaceOvalOverlay(
                        detected = faceDetected,
                        completed = livenessIdx >= livenessPrompts.size,
                        modifier = Modifier.fillMaxSize()
                    )
                }
            }
        } else if (step == 2 && hasCamera) {
            val slot = fingerSlots[fingerIdx]
            val slotTitle = when (slot) {
                "rightFour" -> "Right Hand: Align 4 Fingers"
                "leftFour" -> "Left Hand: Align 4 Fingers"
                "rightThumb" -> "Right Thumb: Center Inside Frame"
                else -> "Left Thumb: Center Inside Frame"
            }

            BioCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Step ${fingerIdx + 1}/4 · Finger Scan", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = BrandTeal)
                        Text(slotTitle, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                    }
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (torchOn) Color(0xFFFFF7E6) else SurfaceField,
                        border = androidx.compose.foundation.BorderStroke(1.dp, if (torchOn) SignalAmber.copy(alpha = 0.45f) else BorderHairline),
                        modifier = Modifier.clickable { torchOn = !torchOn }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = if (torchOn) Icons.Default.FlashlightOn else Icons.Default.FlashlightOff,
                                contentDescription = "Toggle Flashlight",
                                tint = if (torchOn) SignalAmber else InkMuted,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(if (torchOn) "Flash ON" else "Flash OFF", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(330.dp)
                            .clip(RoundedCornerShape(18.dp))
                            .background(BrandDeep)
                            .border(2.dp, if (distanceState.lockedGreen) SignalGreen else BrandCyan, RoundedCornerShape(18.dp))
                    ) {
                        CameraPreviewBox(
                            useFrontCamera = false,
                            enableTorch = torchOn,
                            analyzer = remember(fingerIdx) {
                                FingerDistanceAnalyzer(
                                    isThumb = slot.contains("Thumb"),
                                    isLeft = slot.contains("left", ignoreCase = true)
                                ) { dist ->
                                    distanceState = dist
                                    if (dist.lockedGreen && dist.embedding.isNotEmpty()) {
                                        fingerMap[slot] = dist.embedding
                                        if (fingerIdx + 1 < fingerSlots.size) {
                                            fingerIdx += 1
                                        } else {
                                            torchOn = false
                                            scope.launch {
                                                val res = api.registerUser(
                                                    username, phone, cnic, email, password, pin, confirmPin,
                                                    faceVec,
                                                    fingerMap["rightFour"] ?: emptyList(),
                                                    fingerMap["leftFour"] ?: emptyList(),
                                                    fingerMap["rightThumb"] ?: emptyList(),
                                                    fingerMap["leftThumb"] ?: emptyList()
                                                )
                                                res.fold(
                                                    onSuccess = { onSuccess(it.getJSONObject("user")) },
                                                    onFailure = { errorMsg = it.message; step = 0 }
                                                )
                                            }
                                        }
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxSize()
                        )
                        EasypaisaFingerOverlay(
                            slotName = slot,
                            slotAligned = distanceState.slotAligned,
                            lockedGreen = distanceState.lockedGreen,
                            modifier = Modifier.fillMaxSize()
                        )
                    }

                    VerticalCalibrationGauge(
                        offset = distanceState.offset,
                        displayText = distanceState.displayText,
                        lockedGreen = distanceState.lockedGreen,
                        tooClose = distanceState.tooClose
                    )
                }

                val statusLabel = when {
                    distanceState.lockedGreen -> "Optimal Focus 0.00 — Capturing"
                    distanceState.tooClose -> "Too Close (+) — Move phone slightly back"
                    distanceState.tooFar -> "Too Far (-) — Move closer toward 0.00"
                    distanceState.blurry -> "Hold Steady — Focusing fingertip ridges"
                    else -> "Align fingers cleanly inside the capsules"
                }
                Text(
                    statusLabel,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (distanceState.lockedGreen) SignalGreen else BrandTeal
                )
            }
        }
    }
}

@Composable
fun LoginScreen(
    api: BioApiClient,
    hasCamera: Boolean,
    onSpeak: (String) -> Unit,
    onSuccess: (JSONObject) -> Unit,
    onBack: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var identifier by remember { mutableStateOf("") }
    var stage by remember { mutableStateOf(0) } // 0=lookup, 1=choose, 2=scan, 3=pin, 4=forgot
    var modality by remember { mutableStateOf("face") }
    var challengeToken by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var resetCnic by remember { mutableStateOf("") }
    var resetPin by remember { mutableStateOf("") }
    var resetConfirmPin by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf<String?>(null) }

    var faceDetected by remember { mutableStateOf(false) }
    var fingerTorch by remember { mutableStateOf(true) }
    var distanceState by remember {
        mutableStateOf(
            FingerDistanceState(0.0, "--", false, false, false, true, false, listOf(false, false, false, false), emptyList())
        )
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        msg?.let {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFFDF0F0),
                border = androidx.compose.foundation.BorderStroke(1.dp, SignalRed.copy(alpha = 0.3f))
            ) {
                Text(it, color = SignalRed, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(12.dp))
            }
        }

        if (stage == 0) {
            BioCard {
                Text("Biometric Login", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                BioField("Username, Phone, or CNIC", identifier, { identifier = it }, "ali_raza / 03001234567", Icons.Default.Person, required = true)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = onBack, modifier = Modifier.height(52.dp), shape = RoundedCornerShape(14.dp)) {
                        Text("Back", color = InkMuted)
                    }
                    BioPrimaryButton(
                        text = "Continue",
                        onClick = {
                            scope.launch {
                                api.lookupAccount(identifier).fold(
                                    onSuccess = { msg = null; stage = 1 },
                                    onFailure = { msg = it.message }
                                )
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        } else if (stage == 1) {
            BioCard {
                Text("Select Verification Method", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                BioPrimaryButton(
                    text = "Face Liveness Verification",
                    onClick = { modality = "face"; stage = 2; onSpeak("Look straight into camera") },
                    containerColor = BrandTeal
                )
                BioPrimaryButton(
                    text = "Finger Scan (With Auto Flashlight)",
                    onClick = { modality = "finger"; fingerTorch = true; stage = 2 },
                    containerColor = BrandTeal
                )
            }
        } else if (stage == 2 && hasCamera) {
            BioCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        if (modality == "face") "Face Verification" else "Finger Verification (4 Fingers)",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = InkPrimary
                    )
                    if (modality == "finger") {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (fingerTorch) Color(0xFFFFF7E6) else SurfaceField,
                            border = androidx.compose.foundation.BorderStroke(1.dp, BorderHairline),
                            modifier = Modifier.clickable { fingerTorch = !fingerTorch }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    if (fingerTorch) Icons.Default.FlashlightOn else Icons.Default.FlashlightOff,
                                    contentDescription = "Toggle Flash",
                                    tint = if (fingerTorch) SignalAmber else InkMuted,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(if (fingerTorch) "Flash ON" else "Flash OFF", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                if (modality == "face") {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(340.dp)
                            .clip(RoundedCornerShape(18.dp))
                            .background(BrandDeep)
                    ) {
                        CameraPreviewBox(
                            useFrontCamera = true,
                            enableTorch = false,
                            analyzer = remember(modality) {
                                FaceLivenessAnalyzer { state ->
                                    faceDetected = state.detected
                                    if (state.detected && state.embedding.isNotEmpty()) {
                                        scope.launch {
                                            api.verifyBiometric(identifier, "face", state.embedding).fold(
                                                onSuccess = {
                                                    challengeToken = it.getString("challengeToken")
                                                    msg = null
                                                    stage = 3
                                                },
                                                onFailure = { err -> msg = err.message }
                                            )
                                        }
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxSize()
                        )
                        FaceOvalOverlay(detected = faceDetected, completed = false, modifier = Modifier.fillMaxSize())
                    }
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(330.dp)
                                .clip(RoundedCornerShape(18.dp))
                                .background(BrandDeep)
                        ) {
                            CameraPreviewBox(
                                useFrontCamera = false,
                                enableTorch = fingerTorch,
                                analyzer = remember(modality) {
                                    FingerDistanceAnalyzer(isThumb = false) { dist ->
                                        distanceState = dist
                                        if (dist.lockedGreen && dist.embedding.isNotEmpty()) {
                                            fingerTorch = false
                                            scope.launch {
                                                api.verifyBiometric(identifier, "finger", dist.embedding).fold(
                                                    onSuccess = {
                                                        challengeToken = it.getString("challengeToken")
                                                        msg = null
                                                        stage = 3
                                                    },
                                                    onFailure = { err -> msg = err.message }
                                                )
                                            }
                                        }
                                    }
                                },
                                modifier = Modifier.fillMaxSize()
                            )
                            EasypaisaFingerOverlay(
                                slotName = "rightFour",
                                slotAligned = distanceState.slotAligned,
                                lockedGreen = distanceState.lockedGreen,
                                modifier = Modifier.fillMaxSize()
                            )
                        }

                        VerticalCalibrationGauge(
                            offset = distanceState.offset,
                            displayText = distanceState.displayText,
                            lockedGreen = distanceState.lockedGreen,
                            tooClose = distanceState.tooClose
                        )
                    }
                }
            }
        } else if (stage == 3) {
            BioCard {
                Text("Enter Security PIN", fontSize = 19.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                BioPinCells("6-Digit Security PIN", pin, { pin = it }, required = true)
                BioPrimaryButton(
                    text = "Verify PIN & Open Dashboard",
                    onClick = {
                        scope.launch {
                            api.verifyPin(challengeToken, pin).fold(
                                onSuccess = { onSuccess(it.getJSONObject("user")) },
                                onFailure = { msg = it.message }
                            )
                        }
                    }
                )
                TextButton(onClick = { stage = 4 }) {
                    Text("Forgot PIN? Verify with CNIC", color = BrandTeal, fontWeight = FontWeight.SemiBold)
                }
            }
        } else if (stage == 4) {
            BioCard {
                Text("CNIC-Locked PIN Recovery", fontSize = 19.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
                BioField("Registered CNIC Number", resetCnic, { resetCnic = formatCnicDigits(it) }, "35202-1234567-1", Icons.Default.Badge, required = true, keyboardType = KeyboardType.Number, mono = true)
                BioPinCells("New 6-Digit PIN", resetPin, { resetPin = it }, required = true)
                BioPinCells("Confirm New PIN", resetConfirmPin, { resetConfirmPin = it }, required = true)
                BioPrimaryButton(
                    text = "Verify CNIC & Reset PIN",
                    onClick = {
                        scope.launch {
                            api.resetPinWithCnic(identifier, resetCnic, resetPin, resetConfirmPin).fold(
                                onSuccess = { msg = "PIN Updated"; stage = 3 },
                                onFailure = { msg = it.message }
                            )
                        }
                    },
                    containerColor = BrandTeal
                )
            }
        }
    }
}

@Composable
fun RemoteApprovalScreen(api: BioApiClient, hasCamera: Boolean, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var pairingCode by remember { mutableStateOf("") }
    var identifier by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf("") }
    var capturedVec by remember { mutableStateOf<List<Double>>(emptyList()) }
    var status by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        BioCard {
            Text("Approve Remote PC Login", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = InkPrimary)
            BioField("6-Digit PC Pairing Code", pairingCode, { pairingCode = it.filter(Char::isDigit).take(6) }, "123456", Icons.Default.Key, required = true, keyboardType = KeyboardType.Number, mono = true)
            BioField("Username, Phone, or CNIC", identifier, { identifier = it }, "ali_raza", Icons.Default.Person, required = true)
            BioPinCells("6-Digit Security PIN", pin, { pin = it }, required = true)

            if (hasCamera && capturedVec.isEmpty()) {
                Box(
                    modifier = Modifier.fillMaxWidth().height(250.dp).clip(RoundedCornerShape(16.dp)).background(BrandDeep)
                ) {
                    CameraPreviewBox(
                        useFrontCamera = true,
                        enableTorch = false,
                        analyzer = remember {
                            FaceLivenessAnalyzer { st ->
                                if (st.detected && st.embedding.isNotEmpty()) {
                                    capturedVec = st.embedding
                                }
                            }
                        },
                        modifier = Modifier.fillMaxSize()
                    )
                    FaceOvalOverlay(detected = true, completed = false, modifier = Modifier.fillMaxSize())
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(onClick = onBack, modifier = Modifier.height(52.dp), shape = RoundedCornerShape(14.dp)) {
                    Text("Back", color = InkMuted)
                }
                BioPrimaryButton(
                    text = "Verify & Unlock PC",
                    onClick = {
                        scope.launch {
                            api.completeRemotePairing(pairingCode, identifier, "face", capturedVec, pin).fold(
                                onSuccess = { status = it.optString("message") },
                                onFailure = { status = "Error: ${it.message}" }
                            )
                        }
                    },
                    modifier = Modifier.weight(1f)
                )
            }

            status?.let { Text(it, fontWeight = FontWeight.Bold, color = BrandTeal) }
        }
    }
}

@Composable
fun DashboardScreen(user: JSONObject?, onLogout: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(Brush.linearGradient(listOf(BrandDeep, BrandTeal, Color(0xFF13768E))))
                .padding(22.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    BioVaultLogoBadge(46.dp)
                    Column {
                        Text("Authenticated Identity Vault", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
                        Text(
                            "Username: ${user?.optString("username")}",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFFAEEBF0)
                        )
                    }
                }
                Text("Phone: ${user?.optString("phone")}", fontSize = 13.sp, color = Color.White.copy(alpha = 0.85f), fontFamily = FontFamily.Monospace)
                Text("CNIC: ${user?.optString("maskedCnic")}", fontSize = 13.sp, color = Color.White.copy(alpha = 0.9f), fontFamily = FontFamily.Monospace)
            }
        }

        BioPrimaryButton(
            text = "Sign Out",
            onClick = onLogout,
            containerColor = BrandTeal
        )
    }
}
