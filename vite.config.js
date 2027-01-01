import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
    base: "/",

    build: {
        rollupOptions: {
            input: {
                main: resolve(__dirname, "index.html"),
                search: resolve(__dirname, "search.html"),
                details: resolve(__dirname, "details.html"),
                reader: resolve(__dirname, "reader.html"),
                library: resolve(__dirname, "library.html"),
                login: resolve(__dirname, "login.html"),
                register: resolve(__dirname, "register.html"),
                forgotPassword: resolve(__dirname, "forgot-password.html"),
                resetPassword: resolve(__dirname, "reset-password.html"),
                admin: resolve(__dirname, "admin.html")
            }
        }
    }
});
