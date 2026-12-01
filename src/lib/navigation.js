// Navigation de l'espace connecté : source unique pour la barre supérieure, la navigation mobile,
// la palette de commandes (Ctrl+K) et les raccourcis « g + lettre ». Vocabulaire harmonisé.
import { Shield, FileText, Clock, Mail, AlertTriangle, BarChart3, Fingerprint, Share2, Settings, Bell } from 'lucide-react';

export const NAV_ITEMS = [
  { to: '/dashboard', label: 'SALLE DE CONTRÔLE', short: 'Contrôle', icon: Shield, key: 'd', keywords: 'tableau de bord accueil activité' },
  { to: '/files', label: 'FICHIERS TRACÉS', short: 'Fichiers', icon: FileText, key: 'f', keywords: 'documents importer protéger' },
  { to: '/history', label: 'HISTORIQUE', short: 'Historique', icon: Clock, key: 'h', keywords: 'liens protections journal' },
  { to: '/requests', label: 'DEMANDES', short: 'Demandes', icon: Mail, key: 'r', keywords: 'autorisations accès approuver' },
  { to: '/alerts', label: 'INCIDENTS', short: 'Incidents', icon: AlertTriangle, key: 'i', keywords: 'alertes sécurité tentatives' },
  { to: '/reports', label: 'RAPPORTS', short: 'Rapports', icon: BarChart3, key: 'p', keywords: 'preuve pdf export traçabilité' },
  { to: '/forensic', label: 'EMPREINTE', title: 'Empreinte invisible', short: 'Empreinte', icon: Fingerprint, key: 'e', keywords: 'empreinte invisible combinaison forensique stéganographie' },
  { to: '/network', label: 'RÉSEAU', short: 'Réseau', icon: Share2, key: 'n', keywords: 'équipe associés collaborateurs carte' },
];
export const SECONDARY_ITEMS = [
  { to: '/notifications', label: 'NOTIFICATIONS', short: 'Notifications', icon: Bell, key: 'o', keywords: 'messages activité' },
  { to: '/settings', label: 'CONFIGURATION', short: 'Réglages', icon: Settings, key: 's', keywords: 'paramètres compte profil sécurité thème données' },
];
export const ALL_ITEMS = [...NAV_ITEMS, ...SECONDARY_ITEMS];

// Barre d'onglets mobile (5 onglets) et pages du menu « Plus »
const byPath = (p) => ALL_ITEMS.find((i) => i.to === p);
export const MOBILE_TABS = ['/dashboard', '/files', '/alerts', '/network', '/settings'].map(byPath);
export const MOBILE_MORE = ['/history', '/requests', '/reports', '/forensic', '/notifications'].map(byPath);

// Ordre des pages pour le sens des transitions (gauche ou droite) et le balayage entre onglets
export const PAGE_ORDER = ALL_ITEMS.map((i) => i.to);
export const SWIPE_ORDER = MOBILE_TABS.map((i) => i.to);
