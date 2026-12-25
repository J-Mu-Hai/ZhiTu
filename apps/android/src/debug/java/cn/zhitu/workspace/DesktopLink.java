package cn.zhitu.workspace;

import android.net.LocalSocket;
import android.net.LocalSocketAddress;
import android.util.Log;
import java.io.*;
import java.net.*;
import java.util.Set;
import java.util.concurrent.*;

// Only the debug build bridges loopback HTTP to the paired computer.
final class DesktopLink {
    private final Set<Closeable> active = ConcurrentHashMap.newKeySet();
    private final ExecutorService workers = Executors.newCachedThreadPool();
    private final Semaphore slots = new Semaphore(24);
    private ServerSocket listener;

    boolean start() {
        if (listener != null && !listener.isClosed()) return true;
        try {
            ServerSocket server = new ServerSocket(5173, 16, InetAddress.getByName("127.0.0.1"));
            listener = server;
            workers.execute(() -> accept(server));
            return true;
        } catch (IOException error) {
            Log.w("ZhituLink", "Loopback unavailable", error);
            return false;
        }
    }

    private void accept(ServerSocket server) {
        while (!server.isClosed()) {
            try {
                Socket browser = server.accept();
                if (!slots.tryAcquire()) { browser.close(); continue; }
                active.add(browser);
                workers.execute(() -> bridge(browser));
            } catch (IOException error) {
                if (!server.isClosed()) Log.w("ZhituLink", "Accept failed", error);
                break;
            }
        }
    }

    private void bridge(Socket browser) {
        LocalSocket desktop = new LocalSocket();
        active.add(desktop);
        try (Socket local = browser; LocalSocket adb = desktop) {
            adb.connect(new LocalSocketAddress("zhitu_workspace_5173", LocalSocketAddress.Namespace.ABSTRACT));
            InputStream request = local.getInputStream();
            OutputStream upstream = adb.getOutputStream();
            workers.execute(() -> {
                try { copy(request, upstream); adb.shutdownOutput(); }
                catch (IOException ignored) { closeQuietly(adb); }
            });
            copy(adb.getInputStream(), local.getOutputStream());
        } catch (IOException error) {
            if (!desktop.isConnected()) Log.w("ZhituLink", "ADB link unavailable", error);
        } finally {
            active.remove(browser);
            active.remove(desktop);
            slots.release();
        }
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] data = new byte[16384];
        int count;
        while ((count = in.read(data)) != -1) out.write(data, 0, count);
    }

    private static void closeQuietly(Closeable socket) {
        try { socket.close(); } catch (IOException ignored) {}
    }

    void close() {
        if (listener != null) closeQuietly(listener);
        for (Closeable socket : active) closeQuietly(socket);
        workers.shutdownNow();
    }
}
