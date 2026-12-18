package com.biovault.mobile

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.tts.TextToSpeech
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.Executors

private val PrimaryTeal = Color(0xFF0E5A6E)
private val AccentCyan = Color(0xFF22B3BF)
private val ActionOrange = Color(0xFFF47B4C)
private val BgCanvas = Color(0xFFF5F8FA)
private val BorderLight = Color(0xFFE2E9ED)
private val TextDark = Color(0xFF0B2E3A)
private val SuccessGreen = Color(0xFF1E9E6A)
private val ErrorRed = Color(0xFFD93F3F)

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
                    primary = PrimaryTeal,
                    secondary = AccentCyan,
                    background = BgCanvas,
                    surface = Color.White,
                    onBackground = TextDark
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BioVaultAndroidApp(onSpeak: (String) -> Unit) {
    val context = LocalContext.current
    val api = remember { BioApiClient(context) }
    val scope = rememberCoroutineScope()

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
            TopAppBar(
                title = { Text("BioVault", fontWeight = FontWeight.Bold, color = PrimaryTeal) },
                actions = {
                    IconButton(onClick = { screen = AppScreen.SERVER_SETTINGS }) {
                        Icon(Icons.Default.Settings, contentDescription = "Server Settings", tint = PrimaryTeal)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White)
            )
        },
        containerColor = BgCanvas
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
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("BioVault Native Android", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = TextDark)
                Text(
                    "CameraX + ML Kit Face Liveness & 0.00 Finger Distance Calibration connected to Termux / Cloud Server.",
                    fontSize = 14.sp,
                    color = Color(0xFF5B7280)
                )
                Text("Server: $serverUrl", fontSize = 12.sp, color = PrimaryTeal, fontWeight = FontWeight.SemiBold)
            }
        }

        Button(
            onClick = { onNavigate(AppScreen.SIGNUP) },
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(containerColor = ActionOrange)
        ) {
            Text("Create Account (Face + 4 Fingers + Thumbs)", fontWeight = FontWeight.SemiBold)
        }

        OutlinedButton(
            onClick = { onNavigate(AppScreen.LOGIN) },
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(14.dp)
        ) {
            Text("Login (Biometric + 6-Digit PIN)", color = PrimaryTeal, fontWeight = FontWeight.SemiBold)
        }

        OutlinedButton(
            onClick = { onNavigate(AppScreen.REMOTE_PC) },
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(14.dp)
        ) {
            Icon(Icons.Default.Laptop, contentDescription = null, tint = PrimaryTeal)
            Spacer(Modifier.width(8.dp))
            Text("Approve Remote PC Login", color = PrimaryTeal, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
fun ServerSettingsScreen(api: BioApiClient, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    var urlText by remember { mutableStateOf(api.getServerUrl()) }
    var statusText by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Termux / Server Link Settings", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextDark)
        Text(
            "Paste the LAN URL printed by scripts/termux-setup.sh (e.g. http://192.168.1.15:3000) or your Railway URL.",
            fontSize = 13.sp,
            color = Color(0xFF5B7280)
        )

        OutlinedTextField(
            value = urlText,
            onValueChange = { urlText = it },
            label = { Text("Backend Server URL") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Button(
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
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryTeal),
                modifier = Modifier.weight(1f).height(48.dp)
            ) {
                Text("Save & Test Link")
            }

            OutlinedButton(onClick = onBack, modifier = Modifier.height(48.dp)) {
                Text("Back")
            }
        }

        statusText?.let {
            Text(
                it,
                color = if (it.startsWith("Connected")) SuccessGreen else ErrorRed,
                fontWeight = FontWeight.SemiBold,
                fontSize = 13.sp
            )
        }
    }
}

@Composable
fun CameraPreviewBox(
    useFrontCamera: Boolean,
    analyzer: ImageAnalysis.Analyzer,
    modifier: Modifier = Modifier
) {
    val lifecycleOwner = LocalLifecycleOwner.current
    val executor = remember { Executors.newSingleThreadExecutor() }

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
                provider.bindToLifecycle(lifecycleOwner, selector, preview, analysis)
            }, ContextCompat.getMainExecutor(ctx))
            previewView
        },
        modifier = modifier
    )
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
    val fingerMap = remember { mutableStateMapOf<String, List<Double>>() }
    var fingerIdx by remember { mutableStateOf(0) }
    val fingerSlots = listOf("rightFour", "leftFour", "rightThumb", "leftThumb")

    var livenessIdx by remember { mutableStateOf(0) }
    val livenessPrompts = listOf("Look straight", "Turn left", "Turn right", "Look up", "Look down", "Blink eyes")
    var distanceDisplay by remember { mutableStateOf("--") }
    var lockedGreen by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Create Biometric Account", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextDark)

        errorMsg?.let { Text(it, color = ErrorRed, fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }

        if (step == 0) {
            OutlinedTextField(value = username, onValueChange = { username = it }, label = { Text("Username *") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone Number *") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = cnic, onValueChange = { cnic = it }, label = { Text("CNIC (XXXXX-XXXXXXX-X) *") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email (Optional)") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password (Optional)") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = pin, onValueChange = { if (it.length <= 6) pin = it.filter(Char::isDigit) }, label = { Text("6-Digit PIN *") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = confirmPin, onValueChange = { if (it.length <= 6) confirmPin = it.filter(Char::isDigit) }, label = { Text("Confirm 6-Digit PIN *") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())

            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(onClick = onBack, modifier = Modifier.height(50.dp)) { Text("Back") }
                Button(
                    onClick = {
                        if (username.length < 3 || phone.length < 10 || cnic.length < 13 || pin.length != 6 || pin != confirmPin) {
                            errorMsg = "Please complete all required fields and matching 6-digit PIN."
                        } else {
                            errorMsg = null
                            step = 1
                            onSpeak(livenessPrompts[0])
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ActionOrange),
                    modifier = Modifier.weight(1f).height(50.dp)
                ) {
                    Text("Next: Face Verification")
                }
            }
        } else if (step == 1 && hasCamera) {
            Text("Face Liveness: ${livenessPrompts.getOrElse(livenessIdx) { "Captured" }}", fontWeight = FontWeight.SemiBold, color = PrimaryTeal)
            CameraPreviewBox(
                useFrontCamera = true,
                analyzer = remember(livenessIdx) {
                    FaceLivenessAnalyzer { state ->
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
                modifier = Modifier.fillMaxWidth().height(340.dp).border(2.dp, AccentCyan, RoundedCornerShape(16.dp))
            )
        } else if (step == 2 && hasCamera) {
            val slot = fingerSlots[fingerIdx]
            Text("Finger Scan (${fingerIdx + 1}/4): $slot", fontWeight = FontWeight.SemiBold, color = PrimaryTeal)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                CameraPreviewBox(
                    useFrontCamera = false,
                    analyzer = remember(fingerIdx) {
                        FingerDistanceAnalyzer(isThumb = slot.contains("Thumb")) { dist ->
                            distanceDisplay = dist.displayText
                            lockedGreen = dist.lockedGreen
                            if (dist.lockedGreen && dist.embedding.isNotEmpty()) {
                                fingerMap[slot] = dist.embedding
                                if (fingerIdx + 1 < fingerSlots.size) {
                                    fingerIdx += 1
                                } else {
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
                    modifier = Modifier.weight(1f).height(320.dp).border(2.dp, if (lockedGreen) SuccessGreen else AccentCyan, RoundedCornerShape(16.dp))
                )

                Column(
                    modifier = Modifier
                        .width(76.dp)
                        .background(Color.White, RoundedCornerShape(14.dp))
                        .border(1.dp, BorderLight, RoundedCornerShape(14.dp))
                        .padding(10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("+", color = ErrorRed, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(16.dp))
                    Text(
                        distanceDisplay,
                        color = if (lockedGreen) SuccessGreen else TextDark,
                        fontWeight = FontWeight.Bold,
                        fontSize = 18.sp
                    )
                    Spacer(Modifier.height(16.dp))
                    Text("-", color = Color(0xFFD98E04), fontWeight = FontWeight.Bold)
                }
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

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Biometric Login", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextDark)
        msg?.let { Text(it, color = ErrorRed, fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }

        if (stage == 0) {
            OutlinedTextField(value = identifier, onValueChange = { identifier = it }, label = { Text("Username / Phone / CNIC") }, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(onClick = onBack, modifier = Modifier.height(48.dp)) { Text("Back") }
                Button(
                    onClick = {
                        scope.launch {
                            api.lookupAccount(identifier).fold(
                                onSuccess = { msg = null; stage = 1 },
                                onFailure = { msg = it.message }
                            )
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ActionOrange),
                    modifier = Modifier.weight(1f).height(48.dp)
                ) { Text("Continue") }
            }
        } else if (stage == 1) {
            Text("Select One Verification Option", fontWeight = FontWeight.SemiBold)
            Button(
                onClick = { modality = "face"; stage = 2; onSpeak("Look straight into camera") },
                modifier = Modifier.fillMaxWidth().height(50.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryTeal)
            ) { Text("Face Verification") }
            Button(
                onClick = { modality = "finger"; stage = 2 },
                modifier = Modifier.fillMaxWidth().height(50.dp),
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryTeal)
            ) { Text("Finger Verification") }
        } else if (stage == 2 && hasCamera) {
            CameraPreviewBox(
                useFrontCamera = modality == "face",
                analyzer = remember(modality) {
                    if (modality == "face") {
                        FaceLivenessAnalyzer { state ->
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
                    } else {
                        FingerDistanceAnalyzer(isThumb = false) { dist ->
                            if (dist.lockedGreen && dist.embedding.isNotEmpty()) {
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
                    }
                },
                modifier = Modifier.fillMaxWidth().height(340.dp).border(2.dp, AccentCyan, RoundedCornerShape(16.dp))
            )
        } else if (stage == 3) {
            OutlinedTextField(
                value = pin,
                onValueChange = { if (it.length <= 6) pin = it.filter(Char::isDigit) },
                label = { Text("Enter 6-Digit Security PIN") },
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = {
                    scope.launch {
                        api.verifyPin(challengeToken, pin).fold(
                            onSuccess = { onSuccess(it.getJSONObject("user")) },
                            onFailure = { msg = it.message }
                        )
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = ActionOrange),
                modifier = Modifier.fillMaxWidth().height(50.dp)
            ) { Text("Verify PIN & Open Dashboard") }

            TextButton(onClick = { stage = 4 }) {
                Text("Forgot PIN? Verify with CNIC", color = PrimaryTeal)
            }
        } else if (stage == 4) {
            OutlinedTextField(value = resetCnic, onValueChange = { resetCnic = it }, label = { Text("Registered CNIC Number") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = resetPin, onValueChange = { if (it.length <= 6) resetPin = it.filter(Char::isDigit) }, label = { Text("New 6-Digit PIN") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = resetConfirmPin, onValueChange = { if (it.length <= 6) resetConfirmPin = it.filter(Char::isDigit) }, label = { Text("Confirm New PIN") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
            Button(
                onClick = {
                    scope.launch {
                        api.resetPinWithCnic(identifier, resetCnic, resetPin, resetConfirmPin).fold(
                            onSuccess = { msg = "PIN Updated"; stage = 3 },
                            onFailure = { msg = it.message }
                        )
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = PrimaryTeal),
                modifier = Modifier.fillMaxWidth().height(50.dp)
            ) { Text("Verify CNIC & Reset PIN") }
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
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Approve Remote Desktop Login", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = TextDark)
        OutlinedTextField(value = pairingCode, onValueChange = { pairingCode = it.filter(Char::isDigit).take(6) }, label = { Text("6-Digit PC Pairing Code") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = identifier, onValueChange = { identifier = it }, label = { Text("Username / Phone / CNIC") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = pin, onValueChange = { pin = it.filter(Char::isDigit).take(6) }, label = { Text("6-Digit PIN") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())

        if (hasCamera && capturedVec.isEmpty()) {
            CameraPreviewBox(
                useFrontCamera = true,
                analyzer = remember {
                    FaceLivenessAnalyzer { st ->
                        if (st.detected && st.embedding.isNotEmpty()) {
                            capturedVec = st.embedding
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth().height(260.dp)
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedButton(onClick = onBack, modifier = Modifier.height(48.dp)) { Text("Back") }
            Button(
                onClick = {
                    scope.launch {
                        api.completeRemotePairing(pairingCode, identifier, "face", capturedVec, pin).fold(
                            onSuccess = { status = it.optString("message") },
                            onFailure = { status = "Error: ${it.message}" }
                        )
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = ActionOrange),
                modifier = Modifier.weight(1f).height(48.dp)
            ) { Text("Verify & Unlock PC") }
        }

        status?.let { Text(it, fontWeight = FontWeight.SemiBold, color = PrimaryTeal) }
    }
}

@Composable
fun DashboardScreen(user: JSONObject?, onLogout: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Authenticated Identity Vault", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = TextDark)
        Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
            Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Username: ${user?.optString("username")}", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Text("Phone: ${user?.optString("phone")}", fontSize = 14.sp, color = Color(0xFF5B7280))
                Text("CNIC: ${user?.optString("maskedCnic")}", fontSize = 14.sp, color = PrimaryTeal)
            }
        }
        Button(
            onClick = onLogout,
            colors = ButtonDefaults.buttonColors(containerColor = PrimaryTeal),
            modifier = Modifier.fillMaxWidth().height(48.dp)
        ) {
            Text("Sign Out")
        }
    }
}
