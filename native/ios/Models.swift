import Foundation

public struct User: Identifiable, Codable {
    public let id: String
    public var email: String
    public var name: String
    public var dob: String
    public var sex: String // "male" or "female"
    public var heightCm: Double
    public var weightKg: Double
    public var weightUnit: String
    
    public init(id: String, email: String, name: String, dob: String, sex: String, heightCm: Double, weightKg: Double, weightUnit: String = "kg") {
        self.id = id
        self.email = email
        self.name = name
        self.dob = dob
        self.sex = sex
        self.heightCm = heightCm
        self.weightKg = weightKg
        self.weightUnit = weightUnit
    }
}

public struct WorkoutTemplate: Identifiable, Codable {
    public let id: String
    public var name: String
    public var notes: String
    
    public init(id: String, name: String, notes: String = "") {
        self.id = id
        self.name = name
        self.notes = notes
    }
}

public struct FoodLog: Identifiable, Codable {
    public let id: String
    public var date: String
    public var mealSlot: String
    public var name: String
    public var grams: Double?
    public var kcal: Double
    public var proteinG: Double
    public var carbsG: Double
    public var fatG: Double
    
    public init(id: String, date: String, mealSlot: String, name: String, grams: Double? = nil, kcal: Double, proteinG: Double, carbsG: Double, fatG: Double) {
        self.id = id
        self.date = date
        self.mealSlot = mealSlot
        self.name = name
        self.grams = grams
        self.kcal = kcal
        self.proteinG = proteinG
        self.carbsG = carbsG
        self.fatG = fatG
    }
}

public struct DietTargets {
    public let targetKcal: Int
    public let proteinG: Int
    public let carbsG: Int
    public let fatG: Int
    public let bmr: Int
    public let tdee: Int
    public let note: String?
}

public enum Calculations {
    // Epley Formula: 1RM = Weight * (1 + Reps / 30)
    public static func calculateE1RM(weightKg: Double, reps: Int) -> Double {
        guard reps > 0 else { return 0 }
        if reps == 1 { return weightKg }
        let raw = weightKg * (1.0 + Double(reps) / 30.0)
        return (raw * 10).rounded() / 10
    }

    // Mifflin-St Jeor Formula
    public static func calculateDietTargets(
        weightKg: Double,
        heightCm: Double,
        age: Int,
        sex: String,
        activityLevel: Int,
        goal: String
    ) -> DietTargets {
        let s = sex.lowercased() == "female" ? -161.0 : 5.0
        let bmr = 10.0 * weightKg + 6.25 * heightCm - 5.0 * Double(age) + s

        let multiplier: Double
        switch activityLevel {
        case 1: multiplier = 1.20
        case 2: multiplier = 1.375
        case 3: multiplier = 1.55
        case 4: multiplier = 1.725
        case 5: multiplier = 1.90
        default: multiplier = 1.55
        }
        let tdee = bmr * multiplier

        var note: String? = nil
        let targetKcalRaw: Double
        switch goal {
        case "fat_loss":
            if age < 18 {
                note = "Under-18 lifters receive maintenance targets."
                targetKcalRaw = tdee
            } else {
                targetKcalRaw = tdee * 0.80
            }
        case "muscle_gain":
            targetKcalRaw = tdee * 1.10
        default:
            targetKcalRaw = tdee
        }

        let minFloor = sex.lowercased() == "female" ? 1200.0 : 1500.0
        let targetKcal = Int(max(targetKcalRaw, minFloor).rounded())

        let proteinPerKg = goal == "fat_loss" ? 2.2 : 2.0
        let proteinG = Int((weightKg * proteinPerKg).rounded())

        let fatFromKcal = (Double(targetKcal) * 0.25) / 9.0
        let fatFloor = weightKg * 0.6
        let fatG = Int(max(fatFromKcal, fatFloor).rounded())

        let remainingKcal = targetKcal - (proteinG * 4 + fatG * 9)
        let carbsG = Int(max(0.0, Double(remainingKcal) / 4.0).rounded())

        return DietTargets(
            targetKcal = targetKcal,
            proteinG = proteinG,
            carbsG = carbsG,
            fatG = fatG,
            bmr = Int(bmr.rounded()),
            tdee = Int(tdee.rounded()),
            note = note
        )
    }
}
