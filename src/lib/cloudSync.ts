import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type {
  MarketplaceReview,
  NotificationPreferences,
  PublishedApp,
  StudioProject,
} from '../types/studio';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export async function getFirebaseAuthHeaders(): Promise<Record<string, string>> {
  try {
    const token = await auth.currentUser?.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

const MAX_CLOUD_HTML_LENGTH = 395000;

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `item_${Date.now().toString(36)}`;
}

function toIsoString(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val) {
    const ts = val as Timestamp;
    if (typeof ts.toDate === 'function') {
      return ts.toDate().toISOString();
    }
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function loadCloudProjects(uid: string): Promise<StudioProject[]> {
  const path = `users/${uid}/projects`;
  try {
    const q = query(
      collection(db, 'users', uid, 'projects'),
      where('ownerId', '==', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const updatedIso = toIsoString(data.updatedAt);
      const html = typeof data.html === 'string' ? data.html : '';
      const name = typeof data.name === 'string' ? data.name : 'Cloud Project';
      return {
        id: docSnap.id,
        name,
        target: data.target === 'mobile' ? 'mobile' : 'web',
        description: typeof data.description === 'string' ? data.description : '',
        screens: Math.max(1, Number(data.screens) || 1),
        html,
        updatedAt: updatedIso,
        versions: html
          ? [
              {
                id: `cloud_${docSnap.id}`,
                prompt: name,
                summary: typeof data.description === 'string' ? data.description : name,
                html,
                createdAt: updatedIso,
              },
            ]
          : [],
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveProjectToCloud(
  uid: string,
  project: StudioProject,
): Promise<void> {
  const safeId = sanitizeDocId(project.id);
  const path = `users/${uid}/projects/${safeId}`;
  const ref = doc(db, 'users', uid, 'projects', safeId);

  const safeHtml =
    project.html.length > MAX_CLOUD_HTML_LENGTH
      ? project.html.slice(0, MAX_CLOUD_HTML_LENGTH)
      : project.html;

  try {
    const snap = await getDoc(ref);
    const payload = {
      name: (project.name || 'Untitled Project').trim().slice(0, 80),
      target: project.target === 'mobile' ? 'mobile' : 'web',
      description: (project.description || '').trim().slice(0, 300),
      screens: Math.min(50, Math.max(1, Math.round(project.screens) || 1)),
      html: safeHtml,
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteProjectFromCloud(
  uid: string,
  projectId: string,
): Promise<void> {
  const safeId = sanitizeDocId(projectId);
  const path = `users/${uid}/projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncPublishedSiteToCloud(
  uid: string,
  app: PublishedApp,
): Promise<void> {
  const safeSlug = app.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (safeSlug.length < 2) return;

  const path = `publishedSites/${safeSlug}`;
  const ref = doc(db, 'publishedSites', safeSlug);
  const safeProjectId = sanitizeDocId(app.projectId || safeSlug);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        slug: safeSlug,
        ownerId: uid,
        projectId: safeProjectId,
        name: (app.name || 'Published App').trim().slice(0, 80),
        target: app.target === 'mobile' ? 'mobile' : 'web',
        summary: (app.summary || '').trim().slice(0, 240),
        creatorName: (app.creatorName || 'Forma Creator').trim().slice(0, 60),
        priceCents: Math.min(99900, Math.max(0, Math.round(app.priceCents) || 0)),
        views: 0,
        salesCount: 0,
        ...(app.customDomain ? { customDomain: app.customDomain.slice(0, 120) } : {}),
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data().ownerId === uid) {
      await updateDoc(ref, {
        name: (app.name || 'Published App').trim().slice(0, 80),
        target: app.target === 'mobile' ? 'mobile' : 'web',
        summary: (app.summary || '').trim().slice(0, 240),
        creatorName: (app.creatorName || 'Forma Creator').trim().slice(0, 60),
        priceCents: Math.min(99900, Math.max(0, Math.round(app.priceCents) || 0)),
        ...(app.customDomain ? { customDomain: app.customDomain.slice(0, 120) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePublishedSiteFromCloud(
  uid: string,
  slug: string,
): Promise<void> {
  const safeSlug = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (safeSlug.length < 2) return;
  const path = `publishedSites/${safeSlug}`;
  try {
    const ref = doc(db, 'publishedSites', safeSlug);
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data().ownerId === uid) {
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveThemePreferenceToCloud(
  uid: string,
  theme: 'light' | 'dark',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical preference sync
  }
}

export async function syncReviewToCloud(
  uid: string,
  review: MarketplaceReview,
): Promise<void> {
  const safeSlug = review.slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const safeId = sanitizeDocId(review.id);
  if (safeSlug.length < 2) return;

  try {
    await setDoc(doc(db, 'publishedSites', safeSlug, 'reviews', safeId), {
      id: safeId,
      slug: safeSlug,
      authorId: uid,
      reviewerName: review.reviewerName.trim().slice(0, 60),
      rating: Math.min(5, Math.max(1, Math.round(review.rating))),
      comment: review.comment.trim().slice(0, 400),
      verifiedBuyer: Boolean(review.verifiedBuyer),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Server review remains primary if parent cloud doc is absent
  }
}

export async function loadNotificationPrefsFromCloud(
  uid: string,
): Promise<NotificationPreferences | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'notificationPrefs', 'default'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      salesAlerts: Boolean(data.salesAlerts),
      purchaseReceipts: Boolean(data.purchaseReceipts),
      supportUpdates: Boolean(data.supportUpdates),
      payoutReceipts: Boolean(data.payoutReceipts),
    };
  } catch {
    return null;
  }
}

export async function saveNotificationPrefsToCloud(
  uid: string,
  prefs: NotificationPreferences,
): Promise<void> {
  try {
    const ref = doc(db, 'users', uid, 'notificationPrefs', 'default');
    const snap = await getDoc(ref);
    const payload = {
      salesAlerts: Boolean(prefs.salesAlerts),
      purchaseReceipts: Boolean(prefs.purchaseReceipts),
      supportUpdates: Boolean(prefs.supportUpdates),
      payoutReceipts: Boolean(prefs.payoutReceipts),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch {
    // Non-critical cloud preference sync
  }
}
