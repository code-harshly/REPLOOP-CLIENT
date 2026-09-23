package app.reploop.data

import kotlin.math.max
import kotlin.math.roundToInt

data class User(
    val id: String,
    val email: String,
    val name: String,
    val dob: String,
    val sex: String, // "male" | "female"
    val heightCm: Double,
    val weightKg: Double,
    val weightUnit: String = "kg"
)

data class WorkoutSession(
    val id: String,
    val userId: String,
    val templateId: String? = null,
    val name: String,
    val startedAt: Long,
    val endedAt: Long? = null,
    val durationSeconds: Long = 0,
    val status: String = "in_progress" // "in_progress" | "completed"
)

data class LoggedSet(
    val id: String,
    val sessionId: String,
    val exerciseId: String,
    val exerciseName: String,
    val setIndex: Int,
    val weightKg: Double,
    val reps: Int,
    val type: String = "working", // "warmup" | "working" | "failure"
    val note: String? = null
)

data class WorkoutTemplate(
    val id: String,
    val name: String,
    val notes: String = "",
    val exercises: List<TemplateExercise> = emptyList()
)

data class TemplateExercise(
    val exerciseId: String,
    val exerciseName: String,
    val plannedSets: Int = 3
)

data class FoodLog(
    val id: String,
    val date: String, // YYYY-MM-DD
    val mealSlot: String, // "breakfast" | "lunch" | "dinner" | "snack"
    val name: String,
    val grams: Double? = null,
    val kcal: Double,
    val proteinG: Double,
    val carbsG: Double,
    val fatG: Double
)

data class DietTargets(
    val targetKcal: Int,
    val proteinG: Int,
    val carbsG: Int,
    val fatG: Int,
    val bmr: Int,
    val tdee: Int,
    val note: String? = null
)

object Calculations {
    // Epley Formula: 1RM = Weight * (1 + Reps / 30)
    fun calculateE1RM(weightKg: Double, reps: Int): Double {
        if (reps <= 0) return 0.0
        if (reps == 1) return weightKg
        return (weightKg * (1.0 + reps.toDouble() / 30.0) * 10.0).roundToInt() / 10.0
    }

    // Mifflin-St Jeor Formula
    fun calculateDietTargets(
        weightKg: Double,
        heightCm: Double,
        age: Int,
        sex: String,
        activityLevel: Int, // 1 to 5
        goal: String // "fat_loss" | "maintenance" | "muscle_gain"
    ): DietTargets {
        val s = if (sex.lowercase() == "female") -161.0 else 5.0
        val bmr = 10.0 * weightKg + 6.25 * heightCm - 5.0 * age + s

        val multiplier = when (activityLevel) {
            1 -> 1.20
            2 -> 1.375
            3 -> 1.55
            4 -> 1.725
            5 -> 1.90
            else -> 1.55
        }
        val tdee = bmr * multiplier

        var note: String? = null
        val targetKcalRaw = when (goal) {
            "fat_loss" -> {
                if (age < 18) {
                    note = "Under-18 lifters receive maintenance targets."
                    tdee
                } else {
                    tdee * 0.80
                }
            }
            "muscle_gain" -> tdee * 1.10
            else -> tdee
        }

        val minFloor = if (sex.lowercase() == "female") 1200.0 else 1500.0
        val targetKcal = max(targetKcalRaw, minFloor).roundToInt()

        val proteinGPerKg = if (goal == "fat_loss") 2.2 else 2.0
        val proteinG = (weightKg * proteinGPerKg).roundToInt()

        val fatFromKcal = (targetKcal * 0.25) / 9.0
        val fatFloor = weightKg * 0.6
        val fatG = max(fatFromKcal, fatFloor).roundToInt()

        val remainingKcal = targetKcal - (proteinG * 4 + fatG * 9)
        val carbsG = max(0.0, remainingKcal / 4.0).roundToInt()

        return DietTargets(
            targetKcal = targetKcal,
            proteinG = proteinG,
            carbsG = carbsG,
            fatG = fatG,
            bmr = bmr.roundToInt(),
            tdee = tdee.roundToInt(),
            note = note
        )
    }
}
