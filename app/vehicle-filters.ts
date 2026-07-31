export type MileageRangeValue =
  | "all"
  | "0-5000"
  | "5000-11000"
  | "11000-31000"
  | "over-31000";

export const mileageRanges: ReadonlyArray<{
  value: MileageRangeValue;
  label: string;
  minKm: number;
  maxKmExclusive: number | null;
}> = [
  { value: "all", label: "All mileage", minKm: 0, maxKmExclusive: null },
  { value: "0-5000", label: "0–5,000 km", minKm: 0, maxKmExclusive: 5000 },
  { value: "5000-11000", label: "5,000–11,000 km", minKm: 5000, maxKmExclusive: 11000 },
  { value: "11000-31000", label: "11,000–31,000 km", minKm: 11000, maxKmExclusive: 31000 },
  { value: "over-31000", label: "Over 31,000 km", minKm: 31000, maxKmExclusive: null },
];

export function getAvailableGrades(
  vehicles: ReadonlyArray<{ make: string; grade: string }>,
  selectedMake: string,
) {
  return [
    ...new Set(
      vehicles
        .filter(
          (vehicle) =>
            selectedMake === "All makes" || vehicle.make === selectedMake,
        )
        .map((vehicle) => vehicle.grade),
    ),
  ].sort((left, right) => left.localeCompare(right));
}

export function matchesMileageRange(
  vehicle: { kmMin: number; kmMax: number },
  selectedRange: MileageRangeValue,
) {
  if (selectedRange === "all") return true;
  if (vehicle.kmMin === 0 && vehicle.kmMax === 0) return false;

  const range = mileageRanges.find((item) => item.value === selectedRange);
  if (!range) return true;

  return (
    vehicle.kmMin >= range.minKm &&
    (range.maxKmExclusive === null ||
      vehicle.kmMin < range.maxKmExclusive)
  );
}
