import { useEffect, useState } from 'react';
import type { Project } from '../data/projects';
import { fetchRepos, type GitHubRepo } from '../data/githubRepos';

const titleCase = (slug: string): string =>
  slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

/**
 * Builds the project list straight from GitHub: name, description, language, stars, topics and
 * homepage all come from the API, so nothing on the page is hand-written. Forks are dropped.
 */
function fromGitHub(repos: GitHubRepo[]): Project[] {
  return repos
    .filter((repo) => !repo.fork)
    .map((repo) => ({
      name: repo.name,
      description: repo.description?.trim() || 'No description provided.',
      language: repo.language ?? 'Other',
      stars: repo.stars,
      topics: repo.topics.slice(0, 3).map(titleCase),
      url: repo.html_url,
      // No demo link for this site's own repo (the github.io root): it would just link back to the page you are on.
      // Project pages under it, such as longpanzhou.github.io/quant-trader/, are real demos and keep their link.
      demoUrl:
        repo.homepage?.startsWith('http') && !/^https?:\/\/[^/]+\.github\.io\/?$/i.test(repo.homepage.trim())
          ? repo.homepage
          : undefined,
      pushedAt: repo.pushed_at,
    }))
    .sort(
      (a, b) =>
        // Most stars first; the same stars, most recently updated first
        b.stars - a.stars ||
        (b.pushedAt ?? '').localeCompare(a.pushedAt ?? '') ||
        a.name.localeCompare(b.name),
    );
}

const ASK_AGAIN_MS = 60 * 1000;

/**
 * The project list plus whether the live fetch is still pending. The list is empty while loading, and
 * stays so while GitHub cannot be reached and this browser has no earlier list. GitHub is then asked again
 * every minute, so the list comes by itself (its limit of requests per hour is the usual reason).
 */
export function useProjects(enabled = true): { projects: Project[]; loading: boolean } {
  const [list, setList] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let again = 0;
    const ask = () =>
      fetchRepos(controller.signal)
        .then((repos) => setList(fromGitHub(repos)))
        .catch(() => {
          // The page says that the list could not be loaded
          if (!controller.signal.aborted) again = window.setTimeout(ask, ASK_AGAIN_MS);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    void ask();
    return () => {
      window.clearTimeout(again);
      controller.abort();
    };
  }, [enabled]);

  return { projects: list, loading };
}
