package com.jamesdrobitsky.findmywave

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.SystemBarStyle
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.core.tween
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.compose.runtime.Composable
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.jamesdrobitsky.auth.authGraph
import com.jamesdrobitsky.core.data.repository.SessionEvent
import com.jamesdrobitsky.core.data.repository.SupabaseSessionRepo
import com.jamesdrobitsky.core.ui.theme.FindMyWaveTheme
import com.jamesdrobitsky.core.ui.widget.StatusDialog
import com.jamesdrobitsky.core.ui.widget.StatusKind
import com.jamesdrobitsky.dashboard.menuGraph
import com.jamesdrobitsky.profile.profileGraph
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : AppCompatActivity() {

    @Inject
    lateinit var preferenceManager: SupabaseSessionRepo

    private var menuStartDestination by mutableStateOf("onboard")
    private var navController: NavHostController? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        val lightScrim = 0xFF0F2744.toInt()
        val darkScrim = 0xFF60A5FA.toInt()

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(lightScrim, darkScrim),
            navigationBarStyle = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
        )

        menuStartDestination = resolveStartDestination(intent)

        setContent {
            val navControllerInstance = rememberNavController()
            navController = navControllerInstance
            val isLoggedIn by preferenceManager.isLoggedIn.collectAsStateWithLifecycle(initialValue = preferenceManager.getAccessToken() != null)
            val currentBackStackEntry by navControllerInstance.currentBackStackEntryAsState()
            val currentRoute = currentBackStackEntry?.destination?.route

            var showSessionExpiredDialog by remember { mutableStateOf(false) }

            LaunchedEffect(Unit) {
                preferenceManager.sessionEvents.collect { event ->
                    if (event is SessionEvent.SessionExpired) {
                        showSessionExpiredDialog = true
                    }
                }
            }

            val isAnonymous = preferenceManager.isAnonymous()
            LaunchedEffect(isLoggedIn, isAnonymous) {
                if (!isLoggedIn || isAnonymous) {
                    val protectedRoutes = listOf("dashboard", "upload_session", "profile_settings")
                    if (protectedRoutes.any { currentRoute?.startsWith(it) == true }) {
                        navControllerInstance.navigate("find_content") {
                            popUpTo(navControllerInstance.graph.startDestinationId) { inclusive = true }
                        }
                    }
                }
            }

            FindMyWaveTheme {
                if (showSessionExpiredDialog) {
                    StatusDialog(
                        kind = StatusKind.Error,
                        title = "Session Expired",
                        subtitle = "Your session has expired. Please log in again.",
                        buttonText = "OK",
                        onDismiss = {
                            showSessionExpiredDialog = false
                            preferenceManager.clearAuthSession()
                        }
                    )
                }

                FindMyWaveNavHost(
                    navController = navControllerInstance,
                    menuStartDestination = menuStartDestination
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        menuStartDestination = resolveStartDestination(intent)
        navController?.handleDeepLink(intent)
    }

    private fun resolveStartDestination(intent: Intent?): String {
        val uri = intent?.data
        if (uri?.scheme == "com.jamesdrobitsky.findmywave" && uri.host == "login-callback") {
            val token = parseFragment(uri)
            val accessToken = token["access_token"]
            val refreshToken = token["refresh_token"]
            if (!accessToken.isNullOrBlank()) {
                preferenceManager.saveAuthSession(
                    accessToken = accessToken,
                    refreshToken = refreshToken.orEmpty()
                )
                return "dashboard"
            }
        }

        val isLoggedIn = preferenceManager.getAccessToken() != null
        val isAnonymous = preferenceManager.isAnonymous()

        return when {
            isLoggedIn && !isAnonymous -> "dashboard"
            else -> "find_content"
        }
    }

    private fun parseFragment(uri: Uri): Map<String, String> {
        val fragment = uri.fragment ?: return emptyMap()
        return fragment.split("&").mapNotNull { pair ->
            val idx = pair.indexOf('=')
            if (idx > 0) pair.substring(0, idx) to pair.substring(idx + 1) else null
        }.toMap()
    }
}

@Composable
fun FindMyWaveNavHost(
    navController: NavHostController,
    menuStartDestination: String
) {
    NavHost(
        navController = navController,
        startDestination = "menu_route",
        enterTransition = {
            slideIntoContainer(
                towards = AnimatedContentTransitionScope.SlideDirection.Left,
                animationSpec = tween(700) // Duration in milliseconds
            )
        },
        exitTransition = {
            slideOutOfContainer(
                towards = AnimatedContentTransitionScope.SlideDirection.Left,
                animationSpec = tween(700)
            )
        },
        popEnterTransition = {
            slideIntoContainer(
                towards = AnimatedContentTransitionScope.SlideDirection.Right,
                animationSpec = tween(700)
            )
        },
        popExitTransition = {
            slideOutOfContainer(
                towards = AnimatedContentTransitionScope.SlideDirection.Right,
                animationSpec = tween(700)
            )
        }
    ) {
        menuGraph(navController, startDestination = menuStartDestination)
        authGraph(navController)
        profileGraph(navController, onLoggedOut = {
            navController.navigate("find_content") {
                popUpTo("dashboard") { inclusive = true }
            }
        })
    }
}
