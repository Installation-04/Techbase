import { useEffect } from 'react';
import { pageTitle } from './copy.mjs';

// Sets the document title (« Clients — TechIBase ») for as long as the page is mounted,
// so the browser tab, the history and a screen reader's page announcement name the screen.
export default function usePageTitle(name) {
  useEffect(() => {
    const previous = document.title;
    document.title = pageTitle(name);
    return () => { document.title = previous; };
  }, [name]);
}
