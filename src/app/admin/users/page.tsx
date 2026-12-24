'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { ExportOptions, type ExportColumn } from '@/components/ExportOptions';

type UserRow = { id: string; name: string | null; email: string | null; image: string | null;
  department: string | null; role: string; status: string; provider: string; createdAt: string };

const userColumns: ExportColumn<UserRow>[] = [
  { header: 'Name', accessor: (u) => u.name || '-' },
  { header: 'Email', accessor: (u) => u.email || '-' },
  { header: 'Department', accessor: (u) => u.department || '-' },
  { header: 'Role', accessor: 'role' },
  { header: 'Status', accessor: 'status' },
  { header: 'Provider', accessor: 'provider' },
  { header: 'Joined', accessor: (u) => new Date(u.createdAt).toLocaleDateString() },
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const res = await fetch('/api/admin/users');
    if (!res.ok) { setError('Admin access only. Sign in as administrator.'); return; }
    const data = await res.json() as { users: UserRow[] };
    setUsers(data.users);
  }, []);
  useEffect(() => { let cancelled = false; fetch('/api/admin/users').then(async (res) => { if (cancelled) return; if (!res.ok) { setError('Admin access only. Sign in as administrator.'); return; } const data = await res.json() as { users: UserRow[] }; if (!cancelled) setUsers(data.users); }); return () => { cancelled = true; }; }, []);

  const update = async (userId: string, patch: Partial<UserRow>) => {
    await fetch('/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ...patch }) });
    void load();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Users &amp; Access Control</h1>
          <p className="mt-1 text-sm text-gray-600">Approve Google sign-ins, set roles and departments, or block access.</p>
        </div>
        {users.length > 0 && (
          <ExportOptions columns={userColumns} data={users} fileName="users" title="Users" />
        )}
      </div>
      {error && <p className="mt-4 rounded bg-red-50 p-3 text-red-700">{error}</p>}
      <div className="mt-6 space-y-3">
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4">
            {u.image ? <Image src={u.image} alt="" width={40} height={40} className="rounded-full" unoptimized />
              : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 font-bold">{(u.name || u.email || '?')[0]}</span>}
            <div className="min-w-48 flex-1">
              <p className="font-semibold">{u.name || 'No name'}</p>
              <p className="text-sm text-gray-600">{u.email} · {u.provider}</p>
            </div>
            <span className={`rounded-full px-2 py-1 text-xs font-semibold ${u.status === 'active' ? 'bg-green-100 text-green-800' : u.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>{u.status}</span>
            <select value={u.role} onChange={(e) => void update(u.id, { role: e.target.value })} className="rounded border px-2 py-1 text-sm">
              <option value="ADMIN">Admin</option><option value="STAFF">Staff</option><option value="VOLUNTEER">Volunteer</option>
            </select>
            <select value={u.department || ''} onChange={(e) => void update(u.id, { department: e.target.value })} className="rounded border px-2 py-1 text-sm">
              <option value="">No department</option><option>Administration</option><option>Charity</option>
              <option>Education</option><option>Agriculture</option><option>Media</option>
            </select>
            {u.status !== 'active'
              ? <button onClick={() => void update(u.id, { status: 'active' })} className="rounded bg-green-600 px-3 py-1 text-sm font-semibold text-white">Approve</button>
              : <button onClick={() => void update(u.id, { status: 'blocked' })} className="rounded bg-red-600 px-3 py-1 text-sm font-semibold text-white">Block</button>}
          </div>
        ))}
        {!error && users.length === 0 && <p className="text-gray-600">No user accounts yet. They will appear here after first Google sign-in.</p>}
      </div>
    </div>
  );
}
