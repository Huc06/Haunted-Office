import CityView from "@/components/CityView";
import { discoverCity } from "@/lib/city-reader";
import { loadCityGhosts } from "@/lib/city-ghosts";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [city, ghostData] = await Promise.all([discoverCity(), loadCityGhosts()]);
  return <CityView city={city} ghostData={ghostData} />;
}
