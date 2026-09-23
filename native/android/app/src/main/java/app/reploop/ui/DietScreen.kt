package app.reploop.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.reploop.data.*

@Composable
fun DietScreen(
    user: User,
    modifier: Modifier = Modifier
) {
    val dietTargets = remember(user) {
        Calculations.calculateDietTargets(
            weightKg = user.weightKg,
            heightCm = user.heightCm,
            age = 26,
            sex = user.sex,
            activityLevel = 3,
            goal = "fat_loss"
        )
    }

    val sampleLogs = remember {
        listOf(
            FoodLog("1", "2026-09-20", "breakfast", "Greek Yogurt & Berries", 250.0, 220.0, 24.0, 18.0, 2.0),
            FoodLog("2", "2026-09-20", "lunch", "Chicken Breast & Rice", 350.0, 520.0, 55.0, 58.0, 6.0),
            FoodLog("3", "2026-09-20", "dinner", "Salmon with Roasted Greens", 300.0, 480.0, 42.0, 12.0, 22.0)
        )
    }

    val totalKcal = sampleLogs.sumOf { it.kcal }.toInt()
    val totalProtein = sampleLogs.sumOf { it.proteinG }.toInt()
    val totalCarbs = sampleLogs.sumOf { it.carbsG }.toInt()
    val totalFat = sampleLogs.sumOf { it.fatG }.toInt()

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Text(
                text = "NUTRITION & MACROS",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onBackground
            )
            Text(
                text = "Track daily fuel against Mifflin-St Jeor calculated targets.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
                modifier = Modifier.padding(top = 4.dp, bottom = 8.dp)
            )

            // Macro summary card
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(16.dp))
                    .padding(16.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "CALORIES",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "$totalKcal / ${dietTargets.targetKcal} kcal",
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }

                    LinearProgressIndicator(
                        progress = { (totalKcal.toFloat() / dietTargets.targetKcal).coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .clip(RoundedCornerShape(4.dp)),
                        color = MaterialTheme.colorScheme.primary,
                        trackColor = MaterialTheme.colorScheme.surfaceVariant
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        MacroColumn("Protein", "$totalProtein / ${dietTargets.proteinG}g")
                        MacroColumn("Carbs", "$totalCarbs / ${dietTargets.carbsG}g")
                        MacroColumn("Fat", "$totalFat / ${dietTargets.fatG}g")
                    }
                }
            }
        }

        item {
            Text(
                text = "TODAY'S LOGGED MEALS",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                modifier = Modifier.padding(top = 12.dp, bottom = 4.dp)
            )
        }

        items(sampleLogs) { food ->
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp))
                    .padding(14.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = food.name,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "${food.mealSlot.uppercase()} • ${food.proteinG.toInt()}g P • ${food.carbsG.toInt()}g C • ${food.fatG.toInt()}g F",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f),
                            fontSize = 12.sp
                        )
                    }
                    Text(
                        text = "${food.kcal.toInt()} kcal",
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
            }
        }
    }
}

@Composable
private fun MacroColumn(title: String, value: String) {
    Column {
        Text(
            text = title,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold
        )
    }
}
