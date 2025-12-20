export async function loginUser(username, password) {
  // simulasi data user
  const validUser = {
    username: "admin",
    password: "12345",
  };

  if (username === validUser.username && password === validUser.password) {
    return { success: true, message: "Login berhasil" };
  } else {
    return { success: false, message: "Username atau password salah" };
  }
}
