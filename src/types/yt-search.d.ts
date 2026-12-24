declare module 'yt-search' {
  interface VideoSearchResult {
    type: 'video';
    videoId: string;
    url: string;
    title: string;
    description: string;
    image: string;
    thumbnail: string;
    seconds: number;
    timestamp: string;
    duration: {
      toString: () => string;
      seconds: number;
    };
    views: number;
    author: {
      name: string;
      url: string;
    };
  }

  interface SearchResultOptions {
    videos: VideoSearchResult[];
    all: any[];
  }

  function ytSearch(
    query: string | { query: string; pageStart?: number; pageEnd?: number }
  ): Promise<SearchResultOptions>;

  export default ytSearch;
}
