
import { Link } from "react-router-dom";
import { useAuth } from "./auth_context";

export const Navbar = () => {
  const { authUser, user, loading } = useAuth();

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
          user ? (
            <Link className="nav-username" to="/profile">
              {user.username}
            </Link>
          ) : (
            <Link to="/login">Complete setup</Link>
          )
        ) : (
          <Link to="/login">Sign In</Link>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
