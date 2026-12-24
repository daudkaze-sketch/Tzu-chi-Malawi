'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Megaphone, Plus } from 'lucide-react';
import { useLocale } from '@/lib/i18n';
import { ExportOptions, type ExportColumn } from '@/components/ExportOptions';

interface Announcement {
  id: string;
  title: string;
  type?: string;
  messageContent?: string;
  date: string;
  priorityLevel?: string;
  user?: { name?: string; email?: string };
}

const announcementColumns: ExportColumn<Announcement>[] = [
  { header: 'Date', accessor: (a) => new Date(a.date).toLocaleDateString() },
  { header: 'Title', accessor: 'title' },
  { header: 'Type', accessor: (a) => a.type || 'Announcement' },
  { header: 'Priority', accessor: (a) => a.priorityLevel || '-' },
  { header: 'Posted By', accessor: (a) => a.user?.name || 'Staff' },
  { header: 'Message', accessor: (a) => a.messageContent || '-' },
];

export default function AnnouncementsPage() {
  const { t } = useLocale();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const fetchAnnouncements = async () => {
    try {
      const res = await fetch('/api/announcements');
      const data = await res.json();
      setAnnouncements(data.announcements || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  

  if (loading) return <div className="flex items-center justify-center min-h-screen">Loading...</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-gray-800">{t('announcements.title')}</h1>
        <div className="flex flex-wrap items-center gap-3">
          {announcements.length > 0 && (
            <ExportOptions columns={announcementColumns} data={announcements} fileName="announcements" title="Announcements" />
          )}
        <Link
          href="/announcements/new"
          className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition"
        >
          <Plus size={20} />
          <span>Post News</span>
          <span>{t('announcements.postNews')}</span>
        </Link>
        </div>
      </div>

      {announcements.length === 0 ? (
        <div className="bg-white rounded-lg shadow-md p-8 text-center">
          <Megaphone size={48} className="mx-auto text-gray-400 mb-4" />
          <p className="text-gray-600">{t('announcements.noAnnouncements')}</p>
        </div>
      ) : (
        <div className="grid gap-6">
          {announcements.map((announcement) => (
            <div key={announcement.id} className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-xl font-bold text-gray-800">{announcement.title}</h3>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 mt-2">
                    <span>{announcement.user?.name || 'Staff'}</span>
                    <span>•</span>
                    <span>{new Date(announcement.date).toLocaleDateString()}</span>
                    <span>•</span>
                    <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded">{announcement.type || 'Announcement'}</span>
                    {announcement.priorityLevel && (
                      <>
                        <span>•</span>
                        <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded">{announcement.priorityLevel}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <p className="text-gray-700 whitespace-pre-wrap">{announcement.messageContent || 'No details provided yet.'}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
