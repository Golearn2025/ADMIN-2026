"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Briefcase, Car, Truck, Users } from "lucide-react";
import {
  VEHICLE_CATEGORIES,
  VEHICLE_CATEGORY_LABELS,
  VEHICLE_MODEL_LABELS,
  VEHICLE_MODELS,
} from "@/lib/vehicles/catalog";
import { isCatalogFullyElectric } from "@/lib/vehicles/electric";

interface CategoryStats {
  [key: string]: number;
}

interface ModelStats {
  [key: string]: number;
}

interface YearStats {
  [key: number]: number;
}

interface ElectricFleetStats {
  registered: number;
  approved: number;
  compliant: number;
  eligible: number;
  byModel: Record<string, number>;
  byCategory: Record<string, number>;
}

interface FleetStatsCardsProps {
  categoryStats: CategoryStats;
  modelStats: ModelStats;
  yearStats: YearStats;
  electricStats?: ElectricFleetStats;
}

const getCategoryIcon = (category: string) => {
  const icons: { [key: string]: typeof Car } = {
    luxury: Car,
    executive: Briefcase,
    elite: Car,
    suv: Truck,
    elite_suv: Truck,
    mpv: Users,
    jet: Users,
    sprinter: Users,
  };
  return icons[category] || Car;
};

export function FleetStatsCards({
  categoryStats,
  modelStats,
  yearStats,
  electricStats,
}: FleetStatsCardsProps) {
  return (
    <div className="space-y-4 md:space-y-6">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {VEHICLE_CATEGORIES.map((category) => {
          const Icon = getCategoryIcon(category.id);
          return (
            <Card key={category.id}>
              <CardContent className="p-4 md:p-6">
                <div className="text-center space-y-1 md:space-y-2">
                  <div className="flex justify-center">
                    <Icon className="h-6 w-6 md:h-8 md:w-8 text-primary" />
                  </div>
                  <div>
                    <p className="text-xs md:text-sm font-medium text-muted-foreground">
                      {VEHICLE_CATEGORY_LABELS[category.id]}
                    </p>
                    <p className="text-2xl md:text-3xl font-bold">{categoryStats[category.id] || 0}</p>
                    <p className="text-xs text-muted-foreground">ready vehicles</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ready fleet by Model</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            {VEHICLE_MODELS.map((model) => (
              <div key={model.id} className="flex items-center justify-between p-3 border rounded-lg">
                <span className="text-sm font-medium">
                  {VEHICLE_MODEL_LABELS[model.id]}
                  {model.is_electric ? " · Electric" : ""}
                </span>
                <span className="text-lg font-bold">{modelStats[model.id] || 0}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {electricStats ? (
        <Card>
          <CardHeader>
            <CardTitle>Electric fleet</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
              <div className="p-3 border rounded-lg">
                <p className="text-xs text-muted-foreground">Registered</p>
                <p className="text-2xl font-bold">{electricStats.registered}</p>
              </div>
              <div className="p-3 border rounded-lg">
                <p className="text-xs text-muted-foreground">Approved / active</p>
                <p className="text-2xl font-bold">{electricStats.approved}</p>
              </div>
              <div className="p-3 border rounded-lg">
                <p className="text-xs text-muted-foreground">Year-compliant</p>
                <p className="text-2xl font-bold">{electricStats.compliant}</p>
              </div>
              <div className="p-3 border rounded-lg">
                <p className="text-xs text-muted-foreground">Ready / eligible now</p>
                <p className="text-2xl font-bold">{electricStats.eligible}</p>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {VEHICLE_MODELS.filter((model) => isCatalogFullyElectric(model.id)).map((model) => (
                <div key={model.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="text-sm font-medium">{VEHICLE_MODEL_LABELS[model.id]}</span>
                  <span className="text-lg font-bold">{electricStats.byModel[model.id] || 0}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Fully electric classification is independent of commercial category. Hybrid vehicles are not counted as fully electric.
              Compliant and eligible counts use the current operational views and will follow the centralized compliance engine in a later phase.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Ready fleet by Year</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {Object.entries(yearStats)
              .sort(([a], [b]) => parseInt(b) - parseInt(a))
              .map(([year, count]) => (
                <div key={year} className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="text-sm font-medium">{year}</span>
                  <span className="text-lg font-bold">{count}</span>
                </div>
              ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
