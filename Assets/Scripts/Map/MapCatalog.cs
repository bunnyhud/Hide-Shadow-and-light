using HideAndSeek.ScriptableObjects.Configs;
using UnityEngine;

namespace HideAndSeek.Map
{
    [CreateAssetMenu(fileName = "MapCatalog", menuName = "Hide And Seek/Map Catalog")]
    public sealed class MapCatalog : ScriptableObject
    {
        [SerializeField] private MapConfig[] maps;
        public MapConfig[] Maps => maps;
        public MapConfig GetMap(int index)
        {
            if (maps == null || index < 0 || index >= maps.Length) return null;
            return maps[index];
        }
    }
}