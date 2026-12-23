export type TripReplayTrip = {
  booking_id: string;
  reference: string;
  booking_status: string;
  booking_leg_id: string;
  trip_status: string;
  scheduled_at: string | null;
  pickup_address: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_address: string | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  driver_id: string | null;
  driver_name: string | null;
  plate_number: string | null;
  started_at: string | null;
  arrived_at_pickup: string | null;
  passenger_onboard_at: string | null;
  completed_at: string | null;
  pin_count: number;
};

export type TripReplayPin = {
  id: string;
  lat: number;
  lng: number;
  heading: number | null;
  source: "gps" | "status" | string;
  trip_status: string | null;
  place_label?: string | null;
  recorded_at: string;
};

export type TripReplayPayload = {
  trip: TripReplayTrip;
  pins: TripReplayPin[];
};
