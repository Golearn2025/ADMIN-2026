import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { NextRequest, NextResponse } from "next/server";
import { getUserRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { normalizeVehicleColorId } from "@/lib/vehicles/colors";
import {
  canKeepExistingVehicleYear,
  vehicleYearValidationMessage,
} from "@/lib/vehicles/year-policy";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { hasAccess } = await getUserRole();

    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = await createClient();
    const { id } = await params;
    const body = await request.json();

    const {
      license_plate,
      model_id,
      year,
      color_id,
      status,
      status_reason,
      allowed_categories,
    } = body;

    // Validate required fields
    if (!license_plate || !model_id || !year || !color_id) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const { data: existingVehicle, error: existingError } = await supabase
      .from("vehicles")
      .select("id, year")
      .eq("id", id)
      .maybeSingle();

    if (existingError || !existingVehicle) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    if (!canKeepExistingVehicleYear(Number(year), existingVehicle.year)) {
      return NextResponse.json(
        { error: vehicleYearValidationMessage() },
        { status: 400 }
      );
    }

    const normalizedColorId = normalizeVehicleColorId(color_id);
    if (!normalizedColorId) {
      return NextResponse.json(
        { error: "Invalid vehicle colour" },
        { status: 400 }
      );
    }

    // Get vehicle model to determine category
    const { data: model, error: modelError } = await supabase
      .from('vehicle_model_catalog')
      .select('category_id')
      .eq('id', model_id)
      .single();

    if (modelError || !model) {
      return NextResponse.json(
        { error: "Invalid vehicle model" },
        { status: 400 }
      );
    }

    // Update vehicle
    const { data: vehicle, error } = await supabase
      .from('vehicles')
      .update({
        license_plate,
        model_id,
        year,
        color_id: normalizedColorId,
        status,
        status_reason,
        allowed_categories,
        category_id: model.category_id, // Update category based on model
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Error updating vehicle:', error);
      return NextResponse.json(
        { error: "Failed to update vehicle" },
        { status: 500 }
      );
    }

    invalidateFleetDriverStatusCache();
    return NextResponse.json(vehicle);
  } catch (error) {
    console.error('Error in vehicle PATCH:', error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
