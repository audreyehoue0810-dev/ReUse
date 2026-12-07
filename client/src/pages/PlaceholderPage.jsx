import { Link } from 'react-router-dom';
import { Hammer, ArrowLeft } from 'lucide-react';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

/**
 * Page d'attente propre pour les routes qui seront implémentées aux étapes suivantes.
 */
export default function PlaceholderPage({ title, step, description }) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-20">
      <Card className="p-8 sm:p-10 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-reuse-lime mx-auto flex items-center justify-center">
          <Hammer className="w-6 h-6 text-reuse-black" />
        </div>
        <div className="flex justify-center">
          <Badge variant="olive">Prévu à l’étape {step}</Badge>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-reuse-black">
          {title}
        </h1>
        <p className="text-sm sm:text-base text-reuse-gray max-w-lg mx-auto">
          {description}
        </p>
        <div className="pt-2">
          <Link to="/">
            <Button variant="outline">
              <ArrowLeft className="w-4 h-4" />
              Retour à l’accueil
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
