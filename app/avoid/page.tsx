import { allAvoids } from '@/data/avoids';
import AvoidDirectory from './AvoidDirectory';

export default function AvoidPage() {
  return <AvoidDirectory allAvoids={allAvoids} />;
}
