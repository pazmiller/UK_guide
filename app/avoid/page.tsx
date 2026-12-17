import { allAvoids, avoidReviewKey } from '@/data/avoids';
import AvoidDirectory from './AvoidDirectory';

export default function AvoidPage() {
  return <AvoidDirectory allAvoids={allAvoids.map(item => ({ ...item, reviewKey: avoidReviewKey(item.city, item.name) }))} />;
}
