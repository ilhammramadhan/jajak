package dev.jajak.core.account;

import dev.jajak.core.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AccountController {
    record Member(String id, String name) {}

    enum Role { editor, viewer }

    record AdminUser(String email, String name, Role role) {}

    record AdminLogin(String email, String password) {}

    private record StoredAdmin(String email, String name, Role role, String passwordHash) {}

    private final PasswordEncoder passwords = new BCryptPasswordEncoder();
    private final String unknownUserHash = passwords.encode("");
    private final JdbcClient db;

    AccountController(JdbcClient db) {
        this.db = db;
    }

    @GetMapping("/members/{id}")
    Member member(@PathVariable String id) {
        return db.sql("select id, name from member where id = :id")
                .param("id", id)
                .query(Member.class)
                .optional()
                .orElseThrow(ApiException::notFound);
    }

    @PostMapping("/admin-login")
    AdminUser logIn(@RequestBody AdminLogin login) {
        var found = db.sql("select email, name, role, password_hash from admin_user where email = lower(trim(:email))")
                .param("email", login.email())
                .query(StoredAdmin.class)
                .optional();
        // Checks a hash either way, so the response time doesn't reveal which emails exist.
        var hash = found.map(StoredAdmin::passwordHash).orElse(unknownUserHash);
        if (!passwords.matches(login.password(), hash) || found.isEmpty()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "BAD_LOGIN");
        }
        var user = found.get();
        return new AdminUser(user.email(), user.name(), user.role());
    }
}
