# 24 — Diff exact Faza 1, Driver App

**Scop:** păstrarea modificărilor Faza 1 din Driver App, separat de Faza 2 și de working tree-ul preexistent.  
**Repo:** `/Users/kkk/CascadeProjects/Vantage-Lane-App-Driver`  
**Branch:** `v5.0-incoming-offer-alerts-docs-gate` @ `51b4115`  
**Commit Driver App:** nu. Diff-ul de mai jos este înregistrarea autoritativă locală.  
**Producție / build nativ:** neverificate.

Fișierele `useVehicleOnboarding.ts` și `VehicleForm.tsx` conțin și modificări preexistente de capacitate (`capacityMode`, passengers, luggage). Acele hunk-uri **nu** aparțin Fazei 1. Mai jos sunt doar schimbările de politică de ani.

Fișiere Faza 1:
- `src/shared/utils/vehicleYearPolicy.ts` (nou)
- `src/features/settings/constants/vehicleOptions.ts`
- `src/features/onboarding/hooks/useVehicleOnboarding.ts` (doar hunk-urile de ani)
- `src/features/settings/ui/VehicleForm.tsx` (doar hunk-urile de ani)

Working tree preexistent, neatins ca scop Faza 1/2:
- documents-api, signed-document-url, earnings, jobs, onboarding documents, vehicle queries/types, VehicleOnboardingScreen

## `src/shared/utils/vehicleYearPolicy.ts`

```ts
const LONDON_TZ = 'Europe/London';

export function londonCalendarYear(asOf: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: LONDON_TZ,
      year: 'numeric',
    }).format(asOf),
  );
}

export function vehicleYearLookback(asOfYear: number): number {
  return asOfYear >= 2027 ? 4 : 3;
}

export function acceptedVehicleYearBounds(asOf: Date = new Date()) {
  const asOfYear = londonCalendarYear(asOf);
  const lookbackYears = vehicleYearLookback(asOfYear);
  return {
    asOfYear,
    minYear: asOfYear - lookbackYears,
    maxYear: asOfYear,
    lookbackYears,
  };
}

export function acceptedVehicleYears(asOf: Date = new Date()): number[] {
  const { minYear, maxYear } = acceptedVehicleYearBounds(asOf);
  const years: number[] = [];
  for (let year = maxYear; year >= minYear; year -= 1) {
    years.push(year);
  }
  return years;
}

export function isAcceptedVehicleYear(year: number, asOf: Date = new Date()): boolean {
  if (!Number.isInteger(year)) return false;
  const { minYear, maxYear } = acceptedVehicleYearBounds(asOf);
  return year >= minYear && year <= maxYear;
}

export function yearsForVehicleEdit(existingYear?: number | null, asOf: Date = new Date()): number[] {
  const years = acceptedVehicleYears(asOf);
  if (typeof existingYear === 'number' && Number.isInteger(existingYear) && !years.includes(existingYear)) {
    return [existingYear, ...years];
  }
  return years;
}
```

## `src/features/settings/constants/vehicleOptions.ts`

```diff
diff --git a/src/features/settings/constants/vehicleOptions.ts b/src/features/settings/constants/vehicleOptions.ts
index 17b5d72..904f758 100644
--- a/src/features/settings/constants/vehicleOptions.ts
+++ b/src/features/settings/constants/vehicleOptions.ts
@@ -3,6 +3,8 @@
  * Predefined options for vehicle form dropdowns
  */
 
+import { acceptedVehicleYears } from '@shared/utils/vehicleYearPolicy';
+
 export type VehicleMake = 'Mercedes-Benz' | 'BMW' | 'Land Rover';
 
 export const VEHICLE_MAKES: VehicleMake[] = [
@@ -26,7 +28,7 @@ export const VEHICLE_MODELS: Record<VehicleMake, string[]> = {
   ],
 };
 
-export const VEHICLE_YEARS = [2022, 2023, 2024, 2025, 2026];
+export const VEHICLE_YEARS = acceptedVehicleYears();
 
 export const VEHICLE_COLORS = [
   'Black',
```

## Hunk-uri de ani din onboarding și VehicleForm

Onboarding folosește `acceptedVehicleYears()` și `isAcceptedVehicleYear()`.
VehicleForm folosește `acceptedVehicleYears()`, `yearsForVehicleEdit()` și păstrează anul existent la editarea unui vehicul pending.

```diff
diff --git a/src/features/onboarding/hooks/useVehicleOnboarding.ts b/src/features/onboarding/hooks/useVehicleOnboarding.ts
index 65a3bc5..32314fc 100644
--- a/src/features/onboarding/hooks/useVehicleOnboarding.ts
+++ b/src/features/onboarding/hooks/useVehicleOnboarding.ts
@@ -15,6 +15,7 @@ import {
   getVehicleByDriverId,
   VehicleData,
 } from '../services/onboarding-service';
+import { acceptedVehicleYears, isAcceptedVehicleYear } from '@shared/utils/vehicleYearPolicy';
 
 interface VehicleModel {
   id: string;
@@ -23,18 +24,11 @@ interface VehicleModel {
   max_passengers: number;
   max_luggage: number;
   max_age_years: number;
+  is_electric?: boolean;
 }
 
-// Generate valid years array (current year down to max_age_years based on selected model)
-function generateValidYears(maxAgeYears?: number): number[] {
-  const currentYear = new Date().getFullYear();
-  const minYear = maxAgeYears ? currentYear - maxAgeYears : currentYear - 20; // Default 20 years if no model selected
-  const years: number[] = [];
-  // Only allow up to current year (not future years)
-  for (let year = currentYear; year >= minYear; year--) {
-    years.push(year);
-  }
-  return years;
+function generateValidYears(): number[] {
+  return acceptedVehicleYears();
 }
 
 export function useVehicleOnboarding() {
@@ -44,6 +38,9 @@ export function useVehicleOnboarding() {
   const [selectedColorId, setSelectedColorId] = useState('');
   const [year, setYear] = useState('');
   const [licensePlate, setLicensePlate] = useState('');
+  const [capacityMode, setCapacityMode] = useState<'standard' | 'other'>('standard');
+  const [customPassengers, setCustomPassengers] = useState('');
+  const [customLuggage, setCustomLuggage] = useState('');
   const [loading, setLoading] = useState(false);
   const [loadingData, setLoadingData] = useState(true);
   const [error, setError] = useState<string | null>(null);
@@ -53,7 +50,7 @@ export function useVehicleOnboarding() {
   const selectedModel = models.find(m => m.id === selectedModelId);
   
   // Generate valid years based on selected model's max_age_years
-  const validYears = generateValidYears(selectedModel?.max_age_years);
+  const validYears = generateValidYears();
 
   useEffect(() => {
     const loadData = async () => {
@@ -87,6 +84,17 @@ export function useVehicleOnboarding() {
           
           // Set license plate from database
           setLicensePlate(vehicleData.license_plate || '');
+          const selected = modelsData.find((model) => model.id === vehicleData.model_id);
+          const vehiclePassengers = Number(vehicleData.max_passengers);
+          const vehicleLuggage = Number(vehicleData.max_luggage);
+          if (
+            selected &&
+            (vehiclePassengers !== selected.max_passengers || vehicleLuggage !== selected.max_luggage)
+          ) {
+            setCapacityMode('other');
+            setCustomPassengers(String(vehiclePassengers || selected.max_passengers));
+            setCustomLuggage(String(vehicleLuggage || selected.max_luggage));
+          }
           console.log('[VEHICLE] license plate value:', vehicleData.license_plate);
           console.log('[VEHICLE] form populated');
         }
@@ -111,11 +119,26 @@ export function useVehicleOnboarding() {
     }
 
     const yearNum = parseInt(year, 10);
-    if (isNaN(yearNum) || yearNum < 1900 || yearNum > new Date().getFullYear() + 1) {
+    if (isNaN(yearNum) || !isAcceptedVehicleYear(yearNum)) {
       setError('Please enter a valid year');
       return;
     }
 
+    const selected = models.find((model) => model.id === selectedModelId);
+    const passengers =
+      capacityMode === 'other' ? parseInt(customPassengers, 10) : selected?.max_passengers;
+    const luggage =
+      capacityMode === 'other' ? parseInt(customLuggage, 10) : selected?.max_luggage;
+
+    if (!passengers || passengers < 1 || passengers > 20) {
+      setError('Enter a valid passenger number between 1 and 20');
+      return;
+    }
+    if (luggage === undefined || Number.isNaN(luggage) || luggage < 0 || luggage > 30) {
+      setError('Enter a valid luggage number between 0 and 30');
+      return;
+    }
+
     setLoading(true);
     setError(null);
 
@@ -132,6 +155,8 @@ export function useVehicleOnboarding() {
         colorId: selectedColorId,
         year: yearNum,
         licensePlate: licensePlate.trim().toUpperCase(),
+        maxPassengers: passengers,
+        maxLuggage: luggage,
       };
 
       // UPDATE if vehicle exists, CREATE if not
@@ -156,7 +181,17 @@ export function useVehicleOnboarding() {
     } finally {
       setLoading(false);
     }
-  }, [selectedModelId, selectedColorId, year, licensePlate, existingVehicle]);
+  }, [
+    selectedModelId,
+    selectedColorId,
+    year,
+    licensePlate,
+    existingVehicle,
+    capacityMode,
+    customPassengers,
+    customLuggage,
+    models,
+  ]);
 
   return {
     models,
@@ -170,10 +205,21 @@ export function useVehicleOnboarding() {
     loading,
     loadingData,
     error,
-    setSelectedModelId,
+    setSelectedModelId: (value: string) => {
+      setSelectedModelId(value);
+      setCapacityMode('standard');
+      setCustomPassengers('');
+      setCustomLuggage('');
+    },
     setSelectedColorId,
     setYear,
     setLicensePlate,
+    capacityMode,
+    setCapacityMode,
+    customPassengers,
+    setCustomPassengers,
+    customLuggage,
+    setCustomLuggage,
     handleSubmit,
   };
 }

diff --git a/src/features/settings/ui/VehicleForm.tsx b/src/features/settings/ui/VehicleForm.tsx
index 7ffca33..2dd528c 100644
--- a/src/features/settings/ui/VehicleForm.tsx
+++ b/src/features/settings/ui/VehicleForm.tsx
@@ -8,6 +8,7 @@ import {
   getVehicleModels,
   getVehicleColors,
 } from '@features/onboarding/services/onboarding-service';
+import { acceptedVehicleYears, isAcceptedVehicleYear, yearsForVehicleEdit } from '@shared/utils/vehicleYearPolicy';
 
 interface VehicleFormProps {
   data: VehicleData;
@@ -29,6 +30,7 @@ type ModelOption = {
   max_passengers: number;
   max_luggage: number;
   max_age_years: number;
+  is_electric?: boolean;
 };
 
 export default function VehicleForm({
@@ -49,6 +51,9 @@ export default function VehicleForm({
   const [selectedColorId, setSelectedColorId] = useState('');
   const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
   const [licensePlate, setLicensePlate] = useState('');
+  const [capacityMode, setCapacityMode] = useState<'standard' | 'other'>('standard');
+  const [customPassengers, setCustomPassengers] = useState('');
+  const [customLuggage, setCustomLuggage] = useState('');
 
   useEffect(() => {
     if (!showCatalogForm) return;
@@ -77,32 +82,40 @@ export default function VehicleForm({
     setSelectedColorId(data.color_id || '');
     setSelectedYear(String(data.year || new Date().getFullYear()));
     setLicensePlate(data.license_plate || '');
+    const selected = models.find((model) => model.id === data.vehicle_model_id);
+    if (
+      selected &&
+      (data.max_passengers !== selected.max_passengers || data.max_luggage !== selected.max_luggage)
+    ) {
+      setCapacityMode('other');
+      setCustomPassengers(String(data.max_passengers));
+      setCustomLuggage(String(data.max_luggage));
+    } else {
+      setCapacityMode('standard');
+    }
   }, [
     isEditingPending,
     data.vehicle_model_id,
     data.color_id,
     data.year,
     data.license_plate,
+    data.max_passengers,
+    data.max_luggage,
+    models,
   ]);
 
   const selectedModel = models.find((m) => m.id === selectedModelId);
 
   const yearOptions = useMemo(() => {
-    const currentYear = new Date().getFullYear();
-    const maxAgeYears = selectedModel?.max_age_years || 3;
-    const minYear = currentYear - maxAgeYears;
-    const years: { value: string; label: string }[] = [];
-    for (let year = currentYear; year >= minYear; year--) {
-      years.push({ value: String(year), label: String(year) });
-    }
-    return years;
-  }, [selectedModel?.max_age_years]);
+    const years = isEditingPending ? yearsForVehicleEdit(data.year) : acceptedVehicleYears();
+    return years.map((year) => ({ value: String(year), label: String(year) }));
+  }, [isEditingPending, data.year]);
 
   const modelOptions = useMemo(
     () =>
       models.map((model) => ({
         value: model.id,
-        label: `${model.name} · ${model.max_passengers} pax · ${model.max_luggage} bags`,
+        label: `${model.name} · ${model.max_passengers} pax · ${model.max_luggage} bags${model.is_electric ? ' · Electric' : ''}`,
       })),
     [models],
   );
@@ -125,15 +138,34 @@ export default function VehicleForm({
       alert('Please select a valid model');
       return null;
     }
+    const passengers =
+      capacityMode === 'other' ? Number(customPassengers) : selectedModel.max_passengers;
+    const luggage =
+      capacityMode === 'other' ? Number(customLuggage) : selectedModel.max_luggage;
+    if (!passengers || passengers < 1 || passengers > 20) {
+      alert('Enter a valid passenger number between 1 and 20');
+      return null;
+    }
+    if (Number.isNaN(luggage) || luggage < 0 || luggage > 30) {
+      alert('Enter a valid luggage number between 0 and 30');
+      return null;
+    }
+    const yearNumber = Number(selectedYear);
+    if (!isAcceptedVehicleYear(yearNumber) && !(isEditingPending && yearNumber === data.year)) {
+      alert('Please select a valid vehicle year');
+      return null;
+    }
     return {
       make: selectedModel.name,
       model: selectedModel.name,
-      year: Number(selectedYear),
+      year: yearNumber,
       color: vehicleColors.find((c) => c.id === selectedColorId)?.name || '',
       license_plate: licensePlate.trim().toUpperCase(),
       modelId: selectedModelId,
       colorId: selectedColorId,
       categoryId: selectedModel.category_id,
+      maxPassengers: passengers,
+      maxLuggage: luggage,
     };
   };
 
@@ -180,6 +212,9 @@ export default function VehicleForm({
                 onChange={(value) => {
                   setSelectedModelId(value);
                   setSelectedYear(String(new Date().getFullYear()));
+                  setCapacityMode('standard');
+                  setCustomPassengers('');
+                  setCustomLuggage('');
                 }}
                 placeholder="Select a model"
               />
@@ -194,15 +229,60 @@ export default function VehicleForm({
               />
 
               {selectedModel ? (
-                <View style={styles.capacityRow}>
-                  <View style={styles.capacityCard}>
-                    <Text style={styles.capacityLabel}>Passengers</Text>
-                    <Text style={styles.capacityValue}>{selectedModel.max_passengers}</Text>
-                  </View>
-                  <View style={styles.capacityCard}>
-                    <Text style={styles.capacityLabel}>Luggage</Text>
-                    <Text style={styles.capacityValue}>{selectedModel.max_luggage}</Text>
+                <View style={{ gap: spacing.sm }}>
+                  <View style={styles.capacityRow}>
+                    <Pressable
+                      style={[styles.capacityModeBtn, capacityMode === 'standard' && styles.capacityModeBtnActive]}
+                      onPress={() => setCapacityMode('standard')}
+                    >
+                      <Text style={styles.capacityLabel}>
+                        Standard · {selectedModel.max_passengers} pax · {selectedModel.max_luggage} bags
+                      </Text>
+                    </Pressable>
+                    <Pressable
+                      style={[styles.capacityModeBtn, capacityMode === 'other' && styles.capacityModeBtnActive]}
+                      onPress={() => {
+                        setCapacityMode('other');
+                        if (!customPassengers) setCustomPassengers(String(selectedModel.max_passengers));
+                        if (!customLuggage) setCustomLuggage(String(selectedModel.max_luggage));
+                      }}
+                    >
+                      <Text style={styles.capacityLabel}>Other</Text>
+                    </Pressable>
                   </View>
+                  {capacityMode === 'other' ? (
+                    <View style={styles.capacityRow}>
+                      <View style={styles.capacityCard}>
+                        <Text style={styles.capacityLabel}>Passengers</Text>
+                        <TextInput
+                          style={styles.input}
+                          value={customPassengers}
+                          onChangeText={setCustomPassengers}
+                          keyboardType="number-pad"
+                        />
+                      </View>
+                      <View style={styles.capacityCard}>
+                        <Text style={styles.capacityLabel}>Luggage</Text>
+                        <TextInput
+                          style={styles.input}
+                          value={customLuggage}
+                          onChangeText={setCustomLuggage}
+                          keyboardType="number-pad"
+                        />
+                      </View>
+                    </View>
+                  ) : (
+                    <View style={styles.capacityRow}>
+                      <View style={styles.capacityCard}>
+                        <Text style={styles.capacityLabel}>Passengers</Text>
+                        <Text style={styles.capacityValue}>{selectedModel.max_passengers}</Text>
+                      </View>
+                      <View style={styles.capacityCard}>
+                        <Text style={styles.capacityLabel}>Luggage</Text>
+                        <Text style={styles.capacityValue}>{selectedModel.max_luggage}</Text>
+                      </View>
+                    </View>
+                  )}
                 </View>
               ) : null}
 
@@ -336,6 +416,20 @@ const styles = StyleSheet.create({
     fontSize: fontSizes.md,
   },
   capacityRow: { flexDirection: 'row', gap: spacing.sm },
+  capacityModeBtn: {
+    flex: 1,
+    minHeight: 44,
+    borderRadius: radius.md,
+    borderWidth: 1,
+    borderColor: colors.border,
+    backgroundColor: colors.surface,
+    justifyContent: 'center',
+    paddingHorizontal: spacing.sm,
+  },
+  capacityModeBtnActive: {
+    borderColor: colors.accentGold,
+    backgroundColor: colors.accentGoldSoft,
+  },
   capacityCard: {
     flex: 1,
     padding: spacing.sm,
```
