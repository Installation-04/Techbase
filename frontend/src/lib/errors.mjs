// A message a person can act on for a failed request (axios error or anything thrown).
// Distinguishes "the server could not be reached" from "the server said no".
const NETWORK = 'Connexion au serveur impossible. Vérifiez votre réseau, puis réessayez.';

export function errorMessage(err, fallback = 'Une erreur est survenue. Réessayez.') {
  if (!err) return '';
  if (typeof err === 'string') return err;
  const fromServer = err.response?.data?.error;
  if (typeof fromServer === 'string' && fromServer) return fromServer;
  // axios: a request that got no response at all (API down, network cut, offline).
  if ((err.request && !err.response) || err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED') return NETWORK;
  const status = err.response?.status;
  if (status === 401) return 'Votre session a expiré. Reconnectez-vous.';
  if (status === 403) return "Vous n'avez pas la permission d'effectuer cette action.";
  if (status === 404) return 'Élément introuvable. Il a peut-être été supprimé.';
  if (status >= 500) return 'Le serveur a rencontré un problème. Réessayez dans un instant.';
  return fallback;
}
