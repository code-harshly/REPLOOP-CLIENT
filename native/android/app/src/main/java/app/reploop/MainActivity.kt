package app.reploop

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.reploop.data.User
import app.reploop.theme.ReploopTheme
import app.reploop.ui.DietScreen
import app.reploop.ui.WorkoutScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ReploopTheme {
                MainScreen()
            }
        }
    }
}

@Composable
fun MainScreen() {
    var currentTab by remember { mutableIntStateOf(0) }
    val user = remember {
        User(
            id = "user_01",
            email = "athlete@reploop.app",
            name = "Alex Mercer",
            dob = "1998-06-12",
            sex = "male",
            heightCm = 182.0,
            weightKg = 84.0
        )
    }

    Scaffold(
        bottomBar = {
            NavigationBar(
                containerColor = MaterialTheme.colorScheme.surfaceVariant,
                tonalElevation = 8.dp
            ) {
                NavigationBarItem(
                    selected = currentTab == 0,
                    onClick = { currentTab = 0 },
                    icon = { Icon(Icons.Default.Home, contentDescription = "Home") },
                    label = { Text("Home") }
                )
                NavigationBarItem(
                    selected = currentTab == 1,
                    onClick = { currentTab = 1 },
                    icon = { Icon(Icons.Default.List, contentDescription = "Workout") },
                    label = { Text("Workout") }
                )
                NavigationBarItem(
                    selected = currentTab == 2,
                    onClick = { currentTab = 2 },
                    icon = { Icon(Icons.Default.ShoppingCart, contentDescription = "Diet") },
                    label = { Text("Diet") }
                )
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
                .padding(innerPadding)
        ) {
            when (currentTab) {
                0 -> {
                    // Home overview & quick launch
                    WorkoutScreen(
                        onStartWorkout = { currentTab = 1 },
                        modifier = Modifier.fillMaxSize()
                    )
                }
                1 -> {
                    WorkoutScreen(
                        onStartWorkout = { /* launch active session */ },
                        modifier = Modifier.fillMaxSize()
                    )
                }
                2 -> {
                    DietScreen(
                        user = user,
                        modifier = Modifier.fillMaxSize()
                    )
                }
            }
        }
    }
}
