import jwt from 'jsonwebtoken';
import UserModel from '../models/User.js';
import { resolveSide } from '../utils/authSide.js';

const checkUserAuth = async (req, res, next) => {
  let token;
  const { authorization } = req.headers;

  // console.log('authorization check::', authorization);
  
  if (authorization && authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = authorization.split(' ')[1];
      
      // Verify token - FIXED: Use _id instead of userID
      const { _id, side } = jwt.verify(token, process.env.JWT_ACCESS_TOKEN_SECRET_KEY);

      // console.log('userID from token:', _id);
      
      // Get user from token - FIXED: Use _id
      req.user = await UserModel.findById(_id).select('-password');

      // console.log('req.user', req.user);
      
      if (!req.user) {
        return res.status(401).json({
          status: 'failed',
          message: 'Unauthorized User'
        });
      }
      
      if (req.user.status !== 'active') {
        return res.status(401).json({
          status: 'failed',
          message: 'User account is not active'
        });
      }
      
      // The side (student or teacher) this sign-in is on. req.user stays the
      // real account; use effectiveRoles(req) for role checks.
      req.authSide = resolveSide(req.user.roles, side);

      next();
    } catch (error) {
      console.error('Auth middleware error:', error);
      return res.status(401).json({
        status: 'failed',
        message: 'Unauthorized User'
      });
    }
  } else {
    return res.status(401).json({
      status: 'failed',
      message: 'Unauthorized User, No Token'
    });
  }
};

export default checkUserAuth;