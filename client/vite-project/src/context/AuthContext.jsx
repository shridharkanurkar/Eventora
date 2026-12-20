import React from 'react';
import api from '../utils/axios';
export const AuthContext = React.createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = React.useState(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
    setLoading(false);
    }, []);

    const login = async(email,password) => {
      try{
        const { data } = await api.post('/auth/login', { email, password });
        const authenticatedUser = data.user || data;
        if (!authenticatedUser.token || !authenticatedUser.role) {
          throw new Error('Sign-in response did not include valid user details.');
        }
        setUser(authenticatedUser);
        localStorage.setItem('user', JSON.stringify(authenticatedUser));
        localStorage.setItem('token', authenticatedUser.token);
        return authenticatedUser;
      } catch (error) {
        console.error("Login failed:",error);
        throw error;
      }
    };

    const register = async(name, email, password) => {
      try{
        const { data } = await api.post('/auth/register', { name, email, password });
        return data;
      }
      catch(err){
        console.error("Registration failed:",err);
        throw err;
      }
    };

    const verifyOTP = async (email, otp) => {
        try{
            const { data } = await api.post('/auth/verify-otp', { email, otp });
            setUser(data);
            localStorage.setItem("user",JSON.stringify(data));
            localStorage.setItem("token",data.token);
            return data;
        }catch(err)
        {
            console.error("OTP verification failed:", err);
            throw err;

        }
    };

    const logout = () => {
      setUser(null);
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      
    };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, verifyOTP, register}}>
      {children}
    </AuthContext.Provider>
  );
};