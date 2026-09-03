import re

with open('frontend/src/pages/organization/OrganizationPage.tsx', 'r') as f:
    content = f.read()

# 1. Add state for expenseTypes
content = content.replace(
    "const [leaveTypes, setLeaveTypes] = useState<any[]>([]);",
    "const [leaveTypes, setLeaveTypes] = useState<any[]>([]);\n  const [expenseTypes, setExpenseTypes] = useState<any[]>([]);"
)

# 2. Add data fetching
fetch_target = "else if (tab === 'leave-types') {\n        const { data } = await api.get('/leave/types'); setLeaveTypes(data.data);\n      }"
fetch_repl = fetch_target + "\n      else if (tab === 'expense-types') {\n        const { data } = await api.get('/travel-expense/expense-types'); setExpenseTypes(data.data);\n      }"
content = content.replace(fetch_target, fetch_repl)

# 3. Add to TABS
tabs_target = "{ key: 'leave-types' as const, label: 'Leave Types', icon: Calendar },"
tabs_repl = tabs_target + "\n    { key: 'expense-types' as const, label: 'Expense Types', icon: Calendar },"
content = content.replace(tabs_target, tabs_repl)

# 4. Add to permission check for Add button
perm_target = "(tab === 'leave-types' && hasPermission('leave:manage_types')) ||"
perm_repl = perm_target + "\n          (tab === 'expense-types' && hasPermission('travel:manage_expenses')) ||"
content = content.replace(perm_target, perm_repl)

# 5. Add to Add button label
add_btn_target = "Add {tab === 'companies' ? 'Company' : tab === 'holiday-lists' ? 'Holiday List' : tab === 'leave-types' ? 'Leave Type' : tab.charAt(0).toUpperCase() + tab.slice(1, -1)}"
add_btn_repl = "Add {tab === 'companies' ? 'Company' : tab === 'holiday-lists' ? 'Holiday List' : tab === 'leave-types' ? 'Leave Type' : tab === 'expense-types' ? 'Expense Type' : tab.charAt(0).toUpperCase() + tab.slice(1, -1)}"
content = content.replace(add_btn_target, add_btn_repl)

# 6. Add mapping for the tab list
map_target = """          {tab === 'assets' && assets.map((a: any) => (
            <div key={a.id} className="bg-surface p-4 rounded-xl border border-border flex items-center justify-between hover:border-primary-500/30 transition-colors">
              <div>
                <h3 className="font-bold text-text-primary">{a.name}</h3>
                <p className="text-sm text-text-secondary">{a.category} • {a.serialNumber}</p>
                <div className="mt-2">
                  <span className={`px-2 py-1 text-xs rounded-full ${a.condition === 'NEW' ? 'bg-green-500/10 text-green-500' : 'bg-yellow-500/10 text-yellow-500'}`}>
                    {a.condition}
                  </span>
                </div>
              </div>
              {hasPermission('asset:manage') && (
                <div className="flex items-center gap-2">
                  <button onClick={() => setEditItem(a)} className="p-2 text-text-secondary hover:text-primary-600 bg-surface-hover rounded-lg transition-colors"><Edit2 size={16} /></button>
                  <button onClick={() => setDeleteItem(a)} className="p-2 text-text-secondary hover:text-red-500 bg-surface-hover rounded-lg transition-colors"><Trash2 size={16} /></button>
                </div>
              )}
            </div>
          ))}"""

expense_map = """          {tab === 'expense-types' && expenseTypes.map((et: any) => (
            <div key={et.id} className="bg-surface p-4 rounded-xl border border-border flex items-center justify-between hover:border-primary-500/30 transition-colors">
              <div>
                <h3 className="font-bold text-text-primary">{et.name}</h3>
                <p className="text-sm text-text-secondary">Code: {et.code}</p>
              </div>
              <div className="mt-4 flex gap-4 text-xs text-text-secondary">
                {et.maxAmount && <span className="flex items-center gap-1 bg-surface py-1 px-2 rounded border border-border">Max: ₹{et.maxAmount}</span>}
                {et.requiresReceipt && <span className="flex items-center gap-1 bg-surface py-1 px-2 rounded border border-border">Receipt Required</span>}
              </div>
              {hasPermission('travel:manage_expenses') && (
                <div className="flex items-center gap-2">
                  <button onClick={() => setEditItem(et)} className="p-2 text-text-secondary hover:text-primary-600 bg-surface-hover rounded-lg transition-colors"><Edit2 size={16} /></button>
                  <button onClick={() => setDeleteItem(et)} className="p-2 text-text-secondary hover:text-red-500 bg-surface-hover rounded-lg transition-colors"><Trash2 size={16} /></button>
                </div>
              )}
            </div>
          ))}"""
content = content.replace(map_target, expense_map + "\n" + map_target)

# 7. Add to empty state
empty_target = "(tab === 'leave-types' && leaveTypes.length === 0) ||"
empty_repl = empty_target + "\n            (tab === 'expense-types' && expenseTypes.length === 0) ||"
content = content.replace(empty_target, empty_repl)

# 8. Add to showForm Create
create_target = "{showForm && tab === 'leave-types' && <CreateLeaveTypeModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Leave type created successfully'); }} />}"
create_repl = create_target + "\n      {showForm && tab === 'expense-types' && <CreateExpenseTypeModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Expense type created successfully'); }} />}"
content = content.replace(create_target, create_repl)

# 9. Add to editItem Create
edit_target = "{editItem && tab === 'leave-types' && <CreateLeaveTypeModal initialData={editItem} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Leave type updated successfully'); }} />}"
edit_repl = edit_target + "\n      {editItem && tab === 'expense-types' && <CreateExpenseTypeModal initialData={editItem} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Expense type updated successfully'); }} />}"
content = content.replace(edit_target, edit_repl)

# 10. Add to delete endpoint
delete_target = "if (tab === 'leave-types') endpoint = '/leave/types';"
delete_repl = delete_target + "\n              if (tab === 'expense-types') endpoint = '/travel-expense/expense-types';"
content = content.replace(delete_target, delete_repl)

modal_component = """
function CreateExpenseTypeModal({ initialData, onClose, onSuccess }: { initialData?: any; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState(initialData || { name: '', code: '', maxAmount: '', requiresReceipt: false });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const payload = { ...form, maxAmount: form.maxAmount ? Number(form.maxAmount) : null };
      if (initialData) await api.put(`/travel-expense/expense-types/${initialData.id}`, payload);
      else await api.post('/travel-expense/expense-types', payload);
      onSuccess();
    } catch (err: any) { addToast('error', err.response?.data?.message || 'Failed to save'); }
    finally { setLoading(false); }
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-card w-full max-w-md rounded-2xl shadow-xl border border-border">
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-xl font-bold text-text-primary">{initialData ? 'Edit' : 'Create'} Expense Type</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-lg"><Plus size={20} className="rotate-45" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Name *</label>
            <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg" placeholder="e.g. Flight, Hotel, Food" />
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Code *</label>
            <input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg uppercase" placeholder="e.g. FLIGHT" />
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Max Amount (Optional)</label>
            <input type="number" min="0" value={form.maxAmount} onChange={e => setForm({ ...form, maxAmount: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg" placeholder="Limit for this expense" />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" checked={form.requiresReceipt} onChange={e => setForm({ ...form, requiresReceipt: e.target.checked })} id="reqReceipt" />
            <label htmlFor="reqReceipt" className="text-sm text-text-primary cursor-pointer">Requires Receipt/Attachment</label>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 hover:bg-surface rounded-lg text-text-primary">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 bg-primary-600 text-white rounded-lg disabled:opacity-50">Save</button>
          </div>
        </form>
      </div>
    </div>
  );
}
"""

content = content + modal_component

with open('frontend/src/pages/organization/OrganizationPage.tsx', 'w') as f:
    f.write(content)

