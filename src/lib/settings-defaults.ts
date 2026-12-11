export type AppSettings = {
  companyName: string;
  approvalLevels: number;
  operatingStart: string; // "06:00"
  operatingEnd: string; // "21:00"
  maxPassengers: number;
  minLeadHours: number;
  requireRating: boolean;
  blockExpiredDocs: boolean;
  staleApprovalDays: number;
  docReminderDays: number;
  serviceReminderKm: number;
  fuelPricePerLiter: number;
  costPerKmBenchmark: number;
  lowUtilizationPct: number;
  carpoolWindowMin: number; // max difference in departure and return time to share a vehicle
};

export const DEFAULT_SETTINGS: AppSettings = {
  companyName: "PT Contoh Nusantara (data dummy)",
  approvalLevels: 1,
  operatingStart: "06:00",
  operatingEnd: "21:00",
  maxPassengers: 7,
  minLeadHours: 2,
  requireRating: false,
  blockExpiredDocs: true,
  staleApprovalDays: 3,
  docReminderDays: 30,
  serviceReminderKm: 1000,
  fuelPricePerLiter: 13000,
  costPerKmBenchmark: 4000,
  lowUtilizationPct: 20,
  carpoolWindowMin: 60,
};

