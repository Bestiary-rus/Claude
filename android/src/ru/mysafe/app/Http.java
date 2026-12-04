package ru.mysafe.app;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Маленький HTTP-клиент для облака. Стандартный HttpURLConnection не умеет методы WebDAV (MKCOL и другие),
 * поэтому запрос пишется в сокет вручную. Сертификат и имя сервера для https проверяются как обычно.
 */
final class Http {
    private static final int LIMIT = 96 * 1024 * 1024;

    static final class Response {
        int status;
        final Map<String, String> headers = new LinkedHashMap<String, String>();
        byte[] body = new byte[0];
    }

    private Http() {
    }

    static Response request(String method, String address, Map<String, String> headers, byte[] body, int timeoutMs) throws IOException {
        if (!method.matches("[A-Z]{3,12}")) throw new IOException("method");
        URL url = new URL(address);
        boolean tls = "https".equals(url.getProtocol());
        if (!tls && !"http".equals(url.getProtocol())) throw new IOException("scheme");
        String host = url.getHost();
        int port = url.getPort() > 0 ? url.getPort() : tls ? 443 : 80;
        String path = url.getFile() == null || url.getFile().isEmpty() ? "/" : url.getFile();
        if (host.isEmpty() || bad(host) || bad(path)) throw new IOException("url");

        Socket socket = new Socket();
        try {
            socket.connect(new InetSocketAddress(host, port), timeoutMs);
            socket.setSoTimeout(timeoutMs);
            if (tls) {
                SSLSocket ssl = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(socket, host, port, true);
                SSLParameters p = ssl.getSSLParameters();
                p.setEndpointIdentificationAlgorithm("HTTPS"); // имя в сертификате должно совпасть с адресом
                ssl.setSSLParameters(p);
                ssl.startHandshake();
                socket = ssl;
            }
            StringBuilder head = new StringBuilder();
            head.append(method).append(' ').append(path).append(" HTTP/1.1\r\n");
            head.append("Host: ").append(host);
            if (url.getPort() > 0) head.append(':').append(port);
            head.append("\r\nConnection: close\r\nAccept-Encoding: identity\r\nUser-Agent: MoySeif\r\n");
            boolean hasBody = body != null && body.length > 0;
            if (hasBody || !("GET".equals(method) || "HEAD".equals(method) || "OPTIONS".equals(method))) head.append("Content-Length: ").append(hasBody ? body.length : 0).append("\r\n");
            if (headers != null) for (Map.Entry<String, String> h : headers.entrySet()) {
                String k = h.getKey(), v = h.getValue();
                if (k == null || v == null || !k.matches("[A-Za-z0-9-]+") || bad(v)) throw new IOException("header");
                String low = k.toLowerCase(Locale.ROOT);
                if (low.equals("host") || low.equals("connection") || low.equals("content-length") || low.equals("accept-encoding") || low.equals("transfer-encoding")) continue;
                head.append(k).append(": ").append(v).append("\r\n");
            }
            head.append("\r\n");
            OutputStream out = socket.getOutputStream();
            out.write(head.toString().getBytes("ISO-8859-1"));
            if (hasBody) out.write(body);
            out.flush();

            InputStream in = new java.io.BufferedInputStream(socket.getInputStream(), 65536);
            Response r = new Response();
            while (true) { // промежуточные ответы 1xx пропускаем
                String status = line(in);
                String[] parts = status.split(" ", 3);
                if (parts.length < 2 || !parts[0].startsWith("HTTP/")) throw new IOException("status");
                r.status = Integer.parseInt(parts[1].trim());
                r.headers.clear();
                for (String l = line(in); !l.isEmpty(); l = line(in)) {
                    int c = l.indexOf(':');
                    if (c > 0) r.headers.put(l.substring(0, c).trim().toLowerCase(Locale.ROOT), l.substring(c + 1).trim());
                }
                if (r.status >= 200) break;
            }
            if ("HEAD".equals(method) || r.status == 204 || r.status == 304) return r;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            String te = r.headers.get("transfer-encoding"), cl = r.headers.get("content-length");
            if (te != null && te.toLowerCase(Locale.ROOT).contains("chunked")) {
                while (true) {
                    String s = line(in);
                    int semi = s.indexOf(';');
                    int n = Integer.parseInt((semi >= 0 ? s.substring(0, semi) : s).trim(), 16);
                    if (n == 0) break;
                    copy(in, buf, n);
                    line(in);
                }
            } else if (cl != null) {
                copy(in, buf, Long.parseLong(cl.trim()));
            } else {
                byte[] b = new byte[65536];
                for (int n = in.read(b); n >= 0; n = in.read(b)) {
                    buf.write(b, 0, n);
                    if (buf.size() > LIMIT) throw new IOException("big");
                }
            }
            r.body = buf.toByteArray();
            return r;
        } catch (NumberFormatException e) {
            throw new IOException("format");
        } finally {
            try {
                socket.close();
            } catch (IOException e) {
                // уже закрыт
            }
        }
    }

    /** Перевод строки внутри адреса или заголовка позволил бы подделать запрос. */
    private static boolean bad(String s) {
        for (int i = 0; i < s.length(); i++) if (s.charAt(i) < 0x20 || s.charAt(i) == 0x7f) return true;
        return false;
    }

    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream(128);
        while (true) {
            int c = in.read();
            if (c < 0) {
                if (b.size() == 0) throw new EOFException();
                break;
            }
            if (c == '\n') break;
            if (c != '\r') b.write(c);
            if (b.size() > 65536) throw new IOException("line");
        }
        return b.toString("ISO-8859-1");
    }

    private static void copy(InputStream in, ByteArrayOutputStream out, long n) throws IOException {
        if (n < 0 || n + out.size() > LIMIT) throw new IOException("big");
        byte[] b = new byte[65536];
        while (n > 0) {
            int k = in.read(b, 0, (int) Math.min(b.length, n));
            if (k < 0) throw new EOFException();
            out.write(b, 0, k);
            n -= k;
        }
    }
}
