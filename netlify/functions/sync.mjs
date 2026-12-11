// Fonction Netlify : /api/sync (parties synchronisées entre appareils, stockées dans Netlify Blobs)
import { getStore } from '@netlify/blobs';
import { handleSync } from './sync-core.mjs';

export default async (req) => handleSync(req, getStore({ name: 'saves', consistency: 'strong' }));

export const config = { path: '/api/sync' };
