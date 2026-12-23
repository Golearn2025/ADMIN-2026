import { TripReplayPanel } from "@/components/trip-replay/trip-replay-panel";

export default async function TripReplayPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await params;
  return <TripReplayPanel bookingId={bookingId} />;
}
