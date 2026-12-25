'use client';

import { useEffect, useState } from 'react';
import { usersApi } from '@/lib/api/endpoints/users';

let cachedUsersMap: Record<string, string> | null = null;
let inflightUsersPromise: Promise<Record<string, string>> | null = null;

async function fetchUsersMap(): Promise<Record<string, string>> {
  if (cachedUsersMap) return cachedUsersMap;
  if (inflightUsersPromise) return inflightUsersPromise;

  const inflight = usersApi
    .getPublicUsers()
    .then((rawUsers: any) => {
      const list: any[] = Array.isArray(rawUsers)
        ? rawUsers
        : (rawUsers?.users || rawUsers?.data || []);

      const map: Record<string, string> = {};
      for (const u of list) {
        const name =
          u?.name ||
          `${u?.firstName || ''} ${u?.lastName || ''}`.trim() ||
          u?.email ||
          u?.emailAddress ||
          'Unknown';
        if (u?._id) map[String(u._id)] = name;
        if (u?.id) map[String(u.id)] = name;
      }

      if (Object.keys(map).length > 0) {
        cachedUsersMap = map;
      }
      return map;
    })
    .catch((err) => {
      console.error('Failed to fetch users map:', err);
      return {} as Record<string, string>;
    })
    .finally(() => {
      inflightUsersPromise = null;
    });

  inflightUsersPromise = inflight;
  return inflight;
}

export function useUsersMap() {
  const [usersMap, setUsersMap] = useState<Record<string, string>>(cachedUsersMap ?? {});

  useEffect(() => {
    if (cachedUsersMap) {
      setUsersMap(cachedUsersMap);
      return;
    }

    let cancelled = false;
    void fetchUsersMap().then((map) => {
      if (!cancelled) {
        setUsersMap(map);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const getUserName = (id?: string): string => {
    if (!id) return 'Unknown';
    return usersMap[id] ?? id;
  };

  return { usersMap, getUserName };
}
