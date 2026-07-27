const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../../config/database');
const { validate } = require('../../middleware/validation.middleware');
const { body } = require('express-validator');

router.post('/login',
    [
        body('username').notEmpty().withMessage('用户名不能为空'),
        body('password').notEmpty().withMessage('密码不能为空'),
        validate
    ],
    async (req, res, next) => {
        try {
            const { username, password } = req.body;
            
            const result = await query(
                'SELECT * FROM staff WHERE username = $1',
                [username]
            );
            
            if (result.rows.length === 0) {
                return res.status(401).json({ error: '用户名或密码错误' });
            }
            
            const user = result.rows[0];
            
            const isValidPassword = await bcrypt.compare(password, user.password_hash);
            if (!isValidPassword) {
                return res.status(401).json({ error: '用户名或密码错误' });
            }
            
            const token = jwt.sign(
                { userId: user.id, role: user.role },
                process.env.JWT_SECRET,
                { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
            );
            
            res.json({
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    username: user.username,
                    role: user.role,
                    department: user.department
                }
            });
        } catch (err) {
            next(err);
        }
    }
);

router.post('/refresh',
    async (req, res, next) => {
        try {
            const token = req.headers.authorization?.split(' ')[1];
            
            if (!token) {
                return res.status(401).json({ error: '未提供认证令牌' });
            }
            
            const decoded = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: true });
            
            const result = await query(
                'SELECT * FROM staff WHERE id = $1',
                [decoded.userId]
            );
            
            if (result.rows.length === 0) {
                return res.status(401).json({ error: '用户不存在' });
            }
            
            const user = result.rows[0];
            
            const newToken = jwt.sign(
                { userId: user.id, role: user.role },
                process.env.JWT_SECRET,
                { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
            );
            
            res.json({
                token: newToken,
                user: {
                    id: user.id,
                    name: user.name,
                    username: user.username,
                    role: user.role,
                    department: user.department
                }
            });
        } catch (err) {
            next(err);
        }
    }
);

router.post('/logout',
    (req, res) => {
        res.json({ message: '登出成功' });
    }
);

module.exports = router;
