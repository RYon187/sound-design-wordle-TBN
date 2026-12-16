
import { Link } from "react-router-dom";
import { useAuth } from "./auth_context";

export const Navbar = () => {
  // const { authUser, loading, logout } = useAuth();

  const { authUser, user, loading, profileError } = useAuth();

  console.log({
    authUser,
    user,
    loading,
    profileError,
  });

  return (
    <nav className="navbar">
      <div className="nav-left">
        <Link to="/">Game</Link>
        <Link to="/leaderboards">Leaderboards</Link>

        {authUser && user?.isAdmin && (
          <Link to="/dev">Dev</Link>
        )}
      </div>

      <div className="nav-right">
        {loading ? (
          <span>Loading...</span>
        ) : authUser ? (
          <Link className="nav-username" to="/profile">
            {user?.username}
          </Link>
        ) : (
          <Link to="/login">Sign In</Link>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
