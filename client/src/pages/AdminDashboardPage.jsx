import { useEffect, useState } from 'react';
import {
  Users,
  Package,
  ArrowRightLeft,
  Flag,
  Trash2,
  ShieldCheck,
  ShieldOff,
  Plus,
  Check,
  X,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { itemService } from '../services/itemService';
import { STATUS_LABELS, TRANSACTION_TYPE_LABELS, formatPrice } from '../utils/itemLabels';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

export default function AdminDashboardPage() {
  const [tab, setTab] = useState('reports'); // 'reports' | 'items' | 'users' | 'categories'
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [newCatName, setNewCatName] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [s, r, i, u, c] = await Promise.all([
        adminService.getStats(),
        adminService.listReports(),
        adminService.listItems(),
        adminService.listUsers(),
        itemService.listCategories(),
      ]);
      setStats(s);
      setReports(r);
      setItems(i);
      setUsers(u);
      setCategories(c);
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleReportAction(reportId, status, action = 'none') {
    try {
      const res = await adminService.handleReport(reportId, status, action);
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Action impossible.');
    }
  }

  async function handleToggleUser(userId) {
    try {
      const res = await adminService.toggleUserActive(userId);
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Action impossible.');
    }
  }

  async function handleDeleteItem(itemId) {
    if (!window.confirm('Supprimer définitivement cette annonce ?')) return;
    try {
      const res = await adminService.deleteItem(itemId);
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Action impossible.');
    }
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await adminService.createCategory({ name: newCatName.trim(), icon_name: 'Tag' });
      setNewCatName('');
      setFeedback('Catégorie ajoutée.');
      await loadAll();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Impossible de créer la catégorie.');
    }
  }

  async function handleDeleteCategory(catId) {
    try {
      const res = await adminService.deleteCategory(catId);
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Suppression impossible.');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="space-y-1">
        <Badge variant="olive">Administration &amp; Modération</Badge>
        <h1 className="font-display text-3xl font-extrabold text-reuse-black">
          Tableau de bord ReUse
        </h1>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-reuse-lime/40 border border-reuse-olive/20 text-xs font-semibold text-reuse-black">
          {feedback}
        </div>
      )}

      {/* Statistiques globales */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-reuse-gray">
              <span>Utilisateurs</span>
              <Users className="w-4 h-4 text-reuse-olive" />
            </div>
            <p className="font-display text-3xl font-extrabold">{stats.total_users}</p>
            <p className="text-[11px] text-reuse-gray">{stats.active_users} actifs</p>
          </Card>

          <Card className="p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-reuse-gray">
              <span>Annonces</span>
              <Package className="w-4 h-4 text-reuse-olive" />
            </div>
            <p className="font-display text-3xl font-extrabold">{stats.total_items}</p>
            <p className="text-[11px] text-reuse-gray">
              {stats.sale_items} ventes • {stats.gift_items} dons • {stats.exchange_items} échanges
            </p>
          </Card>

          <Card className="p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-reuse-gray">
              <span>Transactions</span>
              <ArrowRightLeft className="w-4 h-4 text-reuse-olive" />
            </div>
            <p className="font-display text-3xl font-extrabold">{stats.total_transactions}</p>
            <p className="text-[11px] text-reuse-gray">
              {stats.completed_transactions} terminées
            </p>
          </Card>

          <Card className="p-5 space-y-1">
            <div className="flex items-center justify-between text-xs text-reuse-gray">
              <span>Signalements en attente</span>
              <Flag className="w-4 h-4 text-red-600" />
            </div>
            <p className="font-display text-3xl font-extrabold">{stats.pending_reports}</p>
            <p className="text-[11px] text-reuse-gray">À modérer</p>
          </Card>
        </div>
      )}

      {/* Onglets */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'reports', label: `Signalements (${reports.length})` },
          { key: 'items', label: `Annonces (${items.length})` },
          { key: 'users', label: `Utilisateurs (${users.length})` },
          { key: 'categories', label: `Catégories (${categories.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
              tab === t.key
                ? 'bg-reuse-olive text-white border-reuse-olive'
                : 'bg-white text-reuse-black border-reuse-border hover:border-reuse-olive'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-reuse-gray">Chargement...</div>
      ) : tab === 'reports' ? (
        <Card className="p-5 space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-reuse-gray text-center py-6">
              Aucun signalement enregistré.
            </p>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="p-4 rounded-2xl bg-reuse-surface border border-reuse-border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={rep.status === 'pending' ? 'lime' : 'neutral'}>
                      {rep.status}
                    </Badge>
                    <Badge variant="olive">
                      {rep.target_type === 'item' ? 'Annonce' : 'Utilisateur'}
                    </Badge>
                    <span className="font-semibold text-sm">
                      {rep.target_label || `#${rep.target_id}`}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-reuse-black">Motif : {rep.reason}</p>
                  {rep.details && <p className="text-xs text-reuse-gray">{rep.details}</p>}
                  <p className="text-[11px] text-reuse-gray">Signalé par {rep.reporter_name}</p>
                </div>

                {rep.status === 'pending' && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {rep.target_type === 'item' ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          handleReportAction(rep.id, 'resolved', 'archive_item')
                        }
                      >
                        <Check className="w-3.5 h-3.5" />
                        Archiver l’annonce
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          handleReportAction(rep.id, 'resolved', 'suspend_user')
                        }
                      >
                        <Check className="w-3.5 h-3.5" />
                        Suspendre le compte
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleReportAction(rep.id, 'dismissed')}
                    >
                      <X className="w-3.5 h-3.5" />
                      Rejeter
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </Card>
      ) : tab === 'items' ? (
        <Card className="p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-reuse-border text-reuse-gray">
                <th className="py-2.5 pr-4">Article</th>
                <th className="py-2.5 pr-4">Vendeur</th>
                <th className="py-2.5 pr-4">Type / Prix</th>
                <th className="py-2.5 pr-4">Statut</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-reuse-border">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 pr-4 font-semibold">{item.title}</td>
                  <td className="py-3 pr-4 text-reuse-gray">{item.seller_name}</td>
                  <td className="py-3 pr-4">
                    {TRANSACTION_TYPE_LABELS[item.transaction_type]} •{' '}
                    {formatPrice(item.price, item.transaction_type)}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge variant="neutral">{STATUS_LABELS[item.status]}</Badge>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : tab === 'users' ? (
        <Card className="p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-reuse-border text-reuse-gray">
                <th className="py-2.5 pr-4">Membre</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Rôle</th>
                <th className="py-2.5 pr-4">Annonces</th>
                <th className="py-2.5 pr-4">Statut</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-reuse-border">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4 font-semibold">{u.name}</td>
                  <td className="py-3 pr-4 text-reuse-gray">{u.email}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={u.role === 'ADMIN' ? 'olive' : 'neutral'}>{u.role}</Badge>
                  </td>
                  <td className="py-3 pr-4">{u.items_count}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={u.is_active ? 'lime' : 'neutral'}>
                      {u.is_active ? 'Actif' : 'Suspendu'}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleUser(u.id)}
                    >
                      {u.is_active ? (
                        <>
                          <ShieldOff className="w-3.5 h-3.5" /> Suspendre
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" /> Réactiver
                        </>
                      )}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="p-6 space-y-5">
          <form onSubmit={handleCreateCategory} className="flex flex-wrap gap-2.5">
            <input
              type="text"
              placeholder="Nouvelle catégorie (ex : Musique & Instruments)"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="flex-1 min-w-[220px] rounded-full border border-reuse-border bg-white px-4 py-2 text-sm focus:outline-none focus:border-reuse-olive"
            />
            <Button type="submit" variant="lime" size="sm">
              <Plus className="w-4 h-4" />
              Ajouter la catégorie
            </Button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="p-3.5 rounded-2xl bg-reuse-surface border border-reuse-border flex items-center justify-between gap-2"
              >
                <div>
                  <p className="font-semibold text-sm">{cat.name}</p>
                  <p className="text-[11px] text-reuse-gray">{cat.items_count} annonce(s)</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id)}
                  className="p-1.5 rounded-lg text-reuse-gray hover:text-red-600 hover:bg-red-50"
                  title="Supprimer la catégorie"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
