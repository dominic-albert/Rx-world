"""Local dev server for RX World: static files with caching disabled so edits show on reload."""
import http.server, os, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5174
    print(f'RX World running at http://localhost:{port}')
    http.server.ThreadingHTTPServer(('', port), NoCache).serve_forever()
