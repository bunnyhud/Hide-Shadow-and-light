using UnityEngine;

namespace HideAndSeek.Map
{
    /// <summary>
    /// Маркер в сцене, в котором генератор может разместить объект карты.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class MapAnchor : MonoBehaviour
    {
        [SerializeField] private MapAnchorType anchorType;
        [SerializeField] private bool randomizeYaw = true;

        public MapAnchorType AnchorType => anchorType;
        public bool RandomizeYaw => randomizeYaw;

        private void OnDrawGizmos()
        {
            Gizmos.color = GetAnchorColor();
            Gizmos.DrawWireSphere(transform.position, 0.45f);
            Gizmos.DrawLine(transform.position, transform.position + transform.forward * 1.2f);
        }

        private Color GetAnchorColor()
        {
            switch (anchorType)
            {
                case MapAnchorType.PlayerStart: return Color.green;
                case MapAnchorType.SeekerStart: return Color.red;
                case MapAnchorType.HidingSpot: return Color.cyan;
                case MapAnchorType.Objective: return Color.yellow;
                case MapAnchorType.Decoration: return Color.gray;
                case MapAnchorType.Exit: return Color.magenta;
                default: return Color.white;
            }
        }
    }
}
