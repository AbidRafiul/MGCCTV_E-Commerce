const connection = require("../config/database");

const NotificationModel = {
  getNotificationsByUserId: async (userId) => {
    const [rows] = await connection.query(
      "SELECT * FROM tr_notifikasi WHERE id_users = ? ORDER BY created_at DESC LIMIT 20",
      [userId]
    );
    return rows;
  },

  getUnreadCount: async (userId) => {
    const [rows] = await connection.query(
      'SELECT COUNT(*)::int AS "unreadCount" FROM tr_notifikasi WHERE id_users = ? AND is_read = 0',
      [userId]
    );
    return rows[0].unreadCount;
  },

  markAsRead: async (idNotifikasi, userId) => {
    const [result] = await connection.query(
      "UPDATE tr_notifikasi SET is_read = 1 WHERE id_notifikasi = ? AND id_users = ?",
      [idNotifikasi, userId]
    );
    return result;
  },

  markAllAsRead: async (userId) => {
    const [result] = await connection.query(
      "UPDATE tr_notifikasi SET is_read = 1 WHERE id_users = ? AND is_read = 0",
      [userId]
    );
    return result;
  },

  createNotification: async (id_users, id_transaksi, tipe, judul, pesan) => {
    const [result] = await connection.query(
      "INSERT INTO tr_notifikasi (id_users, id_transaksi, tipe, judul, pesan, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, NOW()) RETURNING id_notifikasi",
      [id_users, id_transaksi, tipe, judul, pesan]
    );
    return result;
  },

  broadcastToAdmins: async (idTransaksi, tipe, judul, pesan, linkTujuan) => {
    // Ambil semua admin atau superadmin
    const [admins] = await connection.query(
      "SELECT id_users FROM ms_users WHERE role IN ('Admin', 'Superadmin')"
    );

    const adminRows = Array.isArray(admins) ? admins : [];

    if (adminRows.length > 0) {
      let query = "INSERT INTO tr_notifikasi (id_users, id_transaksi, tipe, judul, pesan, link_tujuan, is_read, created_at) VALUES ";
      const placeholders = adminRows.map(() => "(?, ?, ?, ?, ?, ?, 0, NOW())").join(", ");
      query += placeholders;
      
      const flatValues = adminRows.reduce((acc, admin) => {
        return acc.concat([admin.id_users, idTransaksi, tipe, judul, pesan, linkTujuan]);
      }, []);

      const [result] = await connection.query(query, flatValues);
      return result;
    }
    return null;
  }
};

module.exports = NotificationModel;
